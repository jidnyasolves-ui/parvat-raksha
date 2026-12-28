import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { hashSessionToken } from '../lib/authCrypto.ts';
import { db } from '../db/index.ts';
import { authSessions, users } from '../db/schema.ts';
import { getOrCreateFirebaseUser } from '../db/queries.ts';

export interface AuthUserPayload {
  id: number;
  uid: string;
  email: string;
  name: string | null;
  role: 'user' | 'admin';
  sessionRole: 'user' | 'admin';
  authProvider: 'local' | 'firebase';
}

export interface AuthRequest extends Request {
  user?: AuthUserPayload;
  appRole?: 'user' | 'admin';
  sessionTokenHash?: string;
}

async function resolveAuth(req: AuthRequest): Promise<boolean> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const rawToken = authHeader.slice('Bearer '.length).trim();
  if (!rawToken) return false;

  // 1) Check server-side opaque session tokens (PostgreSQL auth_sessions).
  //    Only sessions explicitly created by /api/auth/admin/login or one-time /api/auth/admin/setup
  //    have session_role = 'admin', AND the linked DB user must also have role = 'admin'.
  try {
    const tokenHash = hashSessionToken(rawToken);
    const rows = await db
      .select({
        sessionRole: authSessions.sessionRole,
        expiresAt: authSessions.expiresAt,
        userId: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        userRole: users.role,
        authProvider: users.authProvider,
      })
      .from(authSessions)
      .innerJoin(users, eq(authSessions.userId, users.id))
      .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, new Date())))
      .limit(1);

    if (rows.length > 0) {
      const row = rows[0];
      const isVerifiedAdmin = row.sessionRole === 'admin' && row.userRole === 'admin';
      const effectiveRole: 'user' | 'admin' = isVerifiedAdmin ? 'admin' : 'user';
      req.user = {
        id: row.userId,
        uid: row.uid,
        email: row.email,
        name: row.displayName,
        role: effectiveRole,
        sessionRole: isVerifiedAdmin ? 'admin' : 'user',
        authProvider: row.authProvider === 'firebase' ? 'firebase' : 'local',
      };
      req.appRole = effectiveRole;
      req.sessionTokenHash = tokenHash;
      return true;
    }
  } catch (err) {
    console.error('Session lookup error:', err);
  }

  // 2) Fallback: Firebase Google Sign-In ID token verification.
  //    SECURITY INVARIANT: Firebase / Google Sign-In NEVER grants admin privileges based on email.
  //    Admin access requires the separate /admin password login creating an admin session in DB.
  try {
    const decoded = await adminAuth.verifyIdToken(rawToken);
    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) return false;
    const userRow = await getOrCreateFirebaseUser(decoded.uid, email, decoded.name ?? null);
    req.user = {
      id: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
      name: userRow.displayName,
      role: 'user',
      sessionRole: 'user',
      authProvider: 'firebase',
    };
    req.appRole = 'user';
    return true;
  } catch {
    return false;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const ok = await resolveAuth(req);
  if (!ok || !req.user) {
    res.status(401).json({ error: 'Unauthorized: Please sign in first.' });
    return;
  }
  next();
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  await resolveAuth(req);
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (req.appRole !== 'admin' || req.user?.sessionRole !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Administrator access required.' });
      return;
    }
    next();
  });
};

export function filterCommunityReportsForViewer<
  T extends {
    status: string;
    submittedByUid: string | null;
    contactInfo?: string | null;
  }
>(rows: T[], viewer?: AuthUserPayload | null, isAdmin = false) {
  if (isAdmin) {
    return rows.map((r) => ({ ...r, isOwnReport: viewer?.uid ? r.submittedByUid === viewer.uid : false }));
  }
  const viewerUid = viewer?.uid ?? null;
  return rows
    .filter((r) => r.status === 'Verified' || (viewerUid !== null && r.submittedByUid === viewerUid))
    .map((r) => {
      const isOwn = viewerUid !== null && r.submittedByUid === viewerUid;
      if (isOwn) {
        return { ...r, isOwnReport: true };
      }
      return {
        ...r,
        contactInfo: null,
        submittedByUid: null,
        isOwnReport: false,
      };
    });
}
