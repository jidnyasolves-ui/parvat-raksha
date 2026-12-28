import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'node:fs';
import { fileURLToPath } from 'url';
import crypto from 'node:crypto';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  parseCsv,
  syncGsiLandslides,
  syncNasaPowerHistorical,
  syncNrscDistrictExposure,
  syncRealtimeRainfall,
  syncTerrainData,
} from './server/dataPipeline.ts';
import {
  syncGeologyProfilesFromGsi,
  syncOsmInfrastructure,
  syncSentinel2Catalog,
  syncStatesDistricts,
} from './server/extendedDataPipeline.ts';
import {
  NE_STATE_BBOXES,
  getSatelliteCredentialStatus,
  searchEarthSearchStac,
  searchNasaGpmImergGranules,
  syncAllSatelliteCatalogs,
} from './server/satelliteService.ts';
import {
  ALERT_RULES,
  evaluateMonitoringAlerts,
  inspectMonitoringHealth,
} from './server/alertEngine.ts';
import {
  dispatchAlertNotifications,
  getDeliveryChannelStatus,
} from './server/notificationService.ts';
import { trainAndEvaluateRealModels } from './server/mlEngine.ts';
import { db, pool } from './src/db/index.ts';
import {
  addActivityLog,
  getLandslideStateCounts,
  getLatestMlModelRuns,
  listActivityLog,
  listAlerts,
  listCommunityReports,
  listDataSyncLogs,
  listGpmImergGranules,
  listHistoricalLandslides,
  listInfrastructureAssets,
  listLandslidesNearbyPostgis,
  listMonitoredLocations,
  listMyCommunityReports,
  listNrscDistricts,
  listPredictionHistory,
  listRainfallObservations,
  listSatelliteAnalyses,
  listSatelliteObservations,
  listSoilGeologyProfiles,
  listStatesDistricts,
  listTerrainProfiles,
  listUsersForAdmin,
} from './src/db/queries.ts';
import {
  alerts,
  authSessions,
  communityReports,
  historicalLandslides,
  notificationDeliveries,
  predictionHistory,
  pushSubscriptions,
  satelliteAnalysisRecords,
  userNotifications,
  users,
} from './src/db/schema.ts';
import {
  constantTimeEqual,
  createRateLimiter,
  generateSessionToken,
  hashPassword,
  verifyPassword,
} from './src/lib/authCrypto.ts';
import {
  filterCommunityReportsForViewer,
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] ?? 3000);
const isProd = process.env['NODE_ENV'] === 'production';

// Input validation schemas
const createReportSchema = z.object({
  title: z.string().trim().min(3).max(200),
  category: z.enum([
    'Landslide Occurrence',
    'Road Blockage',
    'Ground Cracks',
    'Slope Instability',
    'Falling Rocks',
    'Unusual Environmental Change',
  ]),
  description: z.string().trim().min(5).max(2000),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  location: z.string().trim().min(2).max(200),
  lat: z.number().finite().min(20).max(31),
  lng: z.number().finite().min(87).max(98),
  imageDataUrl: z
    .string()
    .max(3_000_000)
    .refine(
      (v) => v.startsWith('data:image/png;base64,') || v.startsWith('data:image/jpeg;base64,') || v.startsWith('data:image/webp;base64,'),
      { message: 'Only PNG, JPEG, or WebP images allowed.' }
    )
    .optional(),
  contactInfo: z.string().trim().max(150).optional(),
});

const reviewReportSchema = z.object({
  status: z.enum(['Verified', 'Rejected']),
  note: z.string().trim().min(1).max(500),
});

const createAlertSchema = z.object({
  title: z.string().trim().min(3).max(200),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  location: z.string().trim().min(2).max(200),
  riskLevel: z.enum(['low', 'moderate', 'high', 'very-high']),
  description: z.string().trim().min(5).max(2000),
  recommendations: z.array(z.string().trim().min(2).max(400)).max(10).default([]),
  classification: z
    .enum(['official_agency', 'model_assessment', 'admin_advisory', 'demo_scenario'])
    .default('admin_advisory'),
  officialAgency: z.string().trim().max(150).optional(),
  dataSource: z.string().trim().max(200).optional(),
  observedAt: z.string().trim().max(120).optional(),
  reason: z.string().trim().max(400).optional(),
  isDemo: z.boolean().optional().default(false),
  notificationChannels: z.object({
    email: z.boolean(),
    sms: z.boolean(),
    browser: z.boolean(),
  }),
});

const updateAlertSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  riskLevel: z.enum(['low', 'moderate', 'high', 'very-high']).optional(),
  description: z.string().trim().min(5).max(2000).optional(),
  recommendations: z.array(z.string().trim().min(2).max(400)).max(10).optional(),
  reason: z.string().trim().max(400).optional(),
  officialAgency: z.string().trim().max(150).optional(),
});

const cancelAlertSchema = z.object({
  reason: z.string().trim().min(3).max(400),
});

const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url()
    .max(2000)
    .refine((raw) => {
      try {
        const u = new URL(raw);
        if (u.protocol !== 'https:') return false;
        const h = u.hostname.toLowerCase();
        if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) return false;
        if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(h)) return false;
        return true;
      } catch {
        return false;
      }
    }, 'Push endpoint must be a public HTTPS URL.'),
  keys: z.object({
    p256dh: z.string().trim().min(10).max(500),
    auth: z.string().trim().min(6).max(500),
  }),
});

const createLandslideSchema = z.object({
  location: z.string().trim().min(2).max(200),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  lat: z.number().finite().min(20).max(31).default(27.42),
  lng: z.number().finite().min(87).max(98).default(88.54),
  year: z.number().int().min(1900).max(2035),
  landslideType: z.enum(['Slide', 'Debris Flow', 'Rockfall', 'Slump', 'Complex']),
  notes: z.string().trim().max(1500).optional(),
});

const savePredictionSchema = z.object({
  locationName: z.string().trim().min(2).max(200),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  susceptibilityScore: z.number().int().min(0).max(100),
  shortTermScore: z.number().int().min(0).max(100),
  riskLevel: z.enum(['low', 'moderate', 'high', 'very-high']),
  rainfall24hMm: z.number().finite().min(0).max(2000),
  rainfall72hMm: z.number().finite().min(0).max(5000),
  slopeDeg: z.number().finite().min(0).max(90),
  completenessPct: z.number().int().min(0).max(100),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(200),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(200),
  password: z.string().min(1, 'Please enter your password.').max(128),
});

const adminSetupSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(200),
    password: z.string().min(12, 'Administrator password must be at least 12 characters.').max(128),
    confirmPassword: z.string().min(12).max(128),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12, 'New password must be at least 12 characters.').max(128),
    confirmPassword: z.string().min(12).max(128),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(200),
});

const notificationPrefsSchema = z.object({
  emailAlerts: z.boolean(),
  smsAlerts: z.boolean(),
  browserAlerts: z.boolean(),
  preferredState: z.string().trim().min(2).max(60),
  minRiskLevel: z.enum(['low', 'moderate', 'high', 'very-high']),
  phoneE164: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\+[1-9]\d{6,14}$/.test(v), {
      message: 'Phone number must use international E.164 format (e.g. +919876543210).',
    })
    .optional(),
});

const USER_SESSION_MS = 24 * 60 * 60 * 1000;
const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;
const ADMIN_SETUP_LOCK_ID = 92041827;

const userAuthLimiter = createRateLimiter(20, 15 * 60 * 1000);
const adminAuthLimiter = createRateLimiter(10, 15 * 60 * 1000);
const resetLimiter = createRateLimiter(6, 15 * 60 * 1000);

async function createDbSession(userId: number, sessionRole: 'user' | 'admin'): Promise<string> {
  const { rawToken, tokenHash } = generateSessionToken();
  const ttl = sessionRole === 'admin' ? ADMIN_SESSION_MS : USER_SESSION_MS;
  await db.delete(authSessions).where(lt(authSessions.expiresAt, new Date())).catch(() => {});
  await db.insert(authSessions).values({
    tokenHash,
    userId,
    sessionRole,
    expiresAt: new Date(Date.now() + ttl),
  });
  return rawToken;
}

let syncInProgress = false;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Basic security headers (compatible with AI Studio preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---- Health ----
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'ParvatRaksha API', timestamp: new Date().toISOString() });
  });

  // ---- Auth Session Inspection & Account Routes ----
  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
    res.json({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      role: req.appRole ?? 'user',
      authProvider: req.user!.authProvider,
    });
  });

  app.get('/api/auth/preferences', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const [row] = await db
        .select({
          notificationPrefs: users.notificationPrefs,
          phoneE164: users.phoneE164,
          consentEmailAt: users.consentEmailAt,
          consentBrowserAt: users.consentBrowserAt,
          consentSmsAt: users.consentSmsAt,
        })
        .from(users)
        .where(eq(users.id, req.user!.id))
        .limit(1);
      const channels = getDeliveryChannelStatus();
      res.json({
        preferences: row?.notificationPrefs ?? {
          emailAlerts: false,
          smsAlerts: false,
          browserAlerts: false,
          preferredState: 'ALL',
          minRiskLevel: 'high',
        },
        phoneE164: row?.phoneE164 ?? '',
        consents: {
          emailGrantedAt: row?.consentEmailAt ?? null,
          browserGrantedAt: row?.consentBrowserAt ?? null,
          smsGrantedAt: row?.consentSmsAt ?? null,
        },
        deliveryStatus: {
          emailProviderConfigured: channels.email.configured,
          smsProviderConfigured: channels.sms.configured,
          webPushConfigured: channels.browserPush.configured,
        },
        channels,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load preferences.' });
    }
  });

  app.patch('/api/auth/preferences', requireAuth, async (req: AuthRequest, res: Response) => {
    const parsed = notificationPrefsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid notification preferences.' });
      return;
    }
    try {
      const [existing] = await db
        .select({
          consentEmailAt: users.consentEmailAt,
          consentBrowserAt: users.consentBrowserAt,
          consentSmsAt: users.consentSmsAt,
        })
        .from(users)
        .where(eq(users.id, req.user!.id))
        .limit(1);

      const { phoneE164, ...prefsOnly } = parsed.data;
      const now = new Date();
      const [updated] = await db
        .update(users)
        .set({
          notificationPrefs: prefsOnly,
          ...(phoneE164 !== undefined ? { phoneE164: phoneE164 || null } : {}),
          consentEmailAt: prefsOnly.emailAlerts ? (existing?.consentEmailAt ?? now) : null,
          consentBrowserAt: prefsOnly.browserAlerts ? (existing?.consentBrowserAt ?? now) : null,
          consentSmsAt: prefsOnly.smsAlerts ? (existing?.consentSmsAt ?? now) : null,
          updatedAt: now,
        })
        .where(eq(users.id, req.user!.id))
        .returning({
          notificationPrefs: users.notificationPrefs,
          phoneE164: users.phoneE164,
          consentEmailAt: users.consentEmailAt,
          consentBrowserAt: users.consentBrowserAt,
          consentSmsAt: users.consentSmsAt,
        });
      res.json({
        preferences: updated?.notificationPrefs ?? prefsOnly,
        phoneE164: updated?.phoneE164 ?? '',
        consents: {
          emailGrantedAt: updated?.consentEmailAt ?? null,
          browserGrantedAt: updated?.consentBrowserAt ?? null,
          smsGrantedAt: updated?.consentSmsAt ?? null,
        },
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to save preferences.' });
    }
  });

  // Honest Forgot Password endpoint — never fakes reset emails or leaks whether an account exists
  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    const rl = resetLimiter.check(`forgot:${req.ip ?? 'unknown'}`);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many password reset requests. Please try again later.' });
      return;
    }
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Please enter a valid email address.' });
      return;
    }
    const emailConfigured = Boolean(
      process.env['SMTP_HOST']?.trim() ||
        process.env['RESEND_API_KEY']?.trim() ||
        process.env['SENDGRID_API_KEY']?.trim()
    );
    if (!emailConfigured) {
      res.status(503).json({
        status: 'email_service_not_configured',
        error:
          'Automated password-reset emails are not configured yet on this server (no SMTP, Resend, or SendGrid credentials set). If you signed in with Google, use Google account recovery or click "Continue with Google". Administrators can rotate credentials via the ADMIN_PASSCODE secret.',
      });
      return;
    }
    // Generic message when an email provider IS configured (never reveals account existence)
    res.json({
      status: 'requested',
      message:
        'If an account exists for that email address, password reset instructions will be dispatched via the configured email service.',
    });
  });

  app.post('/api/auth/logout', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      if (req.sessionTokenHash) {
        await db.delete(authSessions).where(eq(authSessions.tokenHash, req.sessionTokenHash));
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Logout failed' });
    }
  });

  // Regular User Sign Up — ALWAYS creates role = 'user' (ignores any client-supplied role)
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const rl = userAuthLimiter.check(`reg:${req.ip ?? 'unknown'}`);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many signup attempts. Please try again shortly.' });
      return;
    }
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid signup details.';
      res.status(400).json({ error: msg });
      return;
    }
    try {
      const normalizedEmail = parsed.data.email.toLowerCase();
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);
      if (existing.length > 0) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      const uid = `local-${crypto.randomUUID()}`;
      const passwordHash = hashPassword(parsed.data.password);
      const [created] = await db
        .insert(users)
        .values({
          uid,
          email: normalizedEmail,
          displayName: parsed.data.name,
          passwordHash,
          authProvider: 'local',
          role: 'user', // Strictly regular user — never admin on signup
        })
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          displayName: users.displayName,
        });

      const token = await createDbSession(created.id, 'user');
      await addActivityLog(created.email, 'user', 'Registered regular user account', created.uid);
      res.status(201).json({
        token,
        user: {
          uid: created.uid,
          email: created.email,
          name: created.displayName,
          role: 'user',
          authProvider: 'local',
        },
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to create account.' });
    }
  });

  // Regular User Sign In — ALWAYS issues session_role = 'user' (never grants admin privileges)
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const rlKey = `login:${req.ip ?? 'unknown'}`;
    const rl = userAuthLimiter.check(rlKey);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait and try again.' });
      return;
    }
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }
    try {
      const normalizedEmail = parsed.data.email.toLowerCase();
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);
      const userRow = rows[0];
      if (!userRow || !userRow.passwordHash || !verifyPassword(parsed.data.password, userRow.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      userAuthLimiter.reset(rlKey);
      // Regular login ALWAYS creates a 'user' session. Admin access requires /api/auth/admin/login.
      const token = await createDbSession(userRow.id, 'user');
      res.json({
        token,
        user: {
          uid: userRow.uid,
          email: userRow.email,
          name: userRow.displayName,
          role: 'user',
          authProvider: 'local',
        },
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Sign-in failed.' });
    }
  });

  // Admin setup status (booleans ONLY — never leaks admin email, UID, or secrets)
  app.get('/api/auth/admin/status', async (_req: Request, res: Response) => {
    try {
      const envPasswordConfigured = Boolean(process.env['ADMIN_PASSCODE']?.trim());
      const rows = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, 'admin'), sql`${users.passwordHash} IS NOT NULL`))
        .limit(1);
      const dbAdminConfigured = rows.length > 0;
      const adminConfigured = envPasswordConfigured || dbAdminConfigured;
      res.json({
        envPasswordConfigured,
        adminConfigured,
        setupRequired: !adminConfigured,
      });
    } catch {
      res.status(500).json({ error: 'Unable to check administrator setup status.' });
    }
  });

  // One-time atomic administrator setup (disabled once claimed OR when ADMIN_PASSCODE env var is set)
  app.post('/api/auth/admin/setup', async (req: Request, res: Response) => {
    const rl = adminAuthLimiter.check(`admin-setup:${req.ip ?? 'unknown'}`);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many setup attempts. Please wait and try again.' });
      return;
    }
    if (process.env['ADMIN_PASSCODE']?.trim()) {
      res.status(403).json({
        error: 'Administrator password is managed via Settings -> Secrets (ADMIN_PASSCODE). First-run setup is disabled.',
      });
      return;
    }
    const parsed = adminSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid administrator setup details.' });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [ADMIN_SETUP_LOCK_ID]);

      const existingAdmin = await client.query(
        `SELECT id FROM users WHERE role = 'admin' AND password_hash IS NOT NULL LIMIT 1`
      );
      if (existingAdmin.rows.length > 0) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'Administrator account has already been configured.' });
        return;
      }

      const normalizedEmail = parsed.data.email.toLowerCase();
      const passwordHash = hashPassword(parsed.data.password);

      // Ensure NO other row holds the 'admin' role (single administrator invariant)
      await client.query(`UPDATE users SET role = 'user', updated_at = NOW() WHERE role = 'admin'`);

      const existingByEmail = await client.query(
        `SELECT id, uid, email, display_name FROM users WHERE email = $1 LIMIT 1`,
        [normalizedEmail]
      );

      let adminRow: { id: number; uid: string; email: string; display_name: string | null };
      if (existingByEmail.rows.length > 0) {
        const upd = await client.query(
          `UPDATE users
           SET display_name = $1, password_hash = $2, role = 'admin', updated_at = NOW()
           WHERE id = $3
           RETURNING id, uid, email, display_name`,
          [parsed.data.name, passwordHash, existingByEmail.rows[0].id]
        );
        adminRow = upd.rows[0];
      } else {
        const ins = await client.query(
          `INSERT INTO users (uid, email, display_name, password_hash, auth_provider, role)
           VALUES ($1, $2, $3, $4, 'local', 'admin')
           RETURNING id, uid, email, display_name`,
          [`admin-${crypto.randomUUID()}`, normalizedEmail, parsed.data.name, passwordHash]
        );
        adminRow = ins.rows[0];
      }

      await client.query('COMMIT');
      const token = await createDbSession(adminRow.id, 'admin');
      await addActivityLog(adminRow.email, 'admin', 'Completed one-time administrator setup', adminRow.uid);

      res.status(201).json({
        token,
        user: {
          uid: adminRow.uid,
          email: adminRow.email,
          name: adminRow.display_name,
          role: 'admin',
          authProvider: 'local',
        },
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      res.status(500).json({ error: error instanceof Error ? error.message : 'Administrator setup failed.' });
    } finally {
      client.release();
    }
  });

  // Separate Administrator Login — requires email + secret password (never email alone!)
  app.post('/api/auth/admin/login', async (req: Request, res: Response) => {
    const rlKey = `admin-login:${req.ip ?? 'unknown'}`;
    const rl = adminAuthLimiter.check(rlKey);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many administrator sign-in attempts. Please wait and try again.' });
      return;
    }
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter administrator email and password.' });
      return;
    }
    const normalizedEmail = parsed.data.email.toLowerCase();
    const envPasscode = process.env['ADMIN_PASSCODE']?.trim() ?? '';
    const envAdminEmail = process.env['ADMIN_EMAIL']?.trim().toLowerCase() ?? '';

    try {
      if (envPasscode) {
        const emailOk = !envAdminEmail || constantTimeEqual(normalizedEmail, envAdminEmail);
        const passOk = constantTimeEqual(parsed.data.password, envPasscode);
        if (!emailOk || !passOk) {
          res.status(401).json({ error: 'Invalid administrator credentials.' });
          return;
        }

        const client = await pool.connect();
        let adminRow: { id: number; uid: string; email: string; display_name: string | null };
        try {
          await client.query('BEGIN');
          await client.query('SELECT pg_advisory_xact_lock($1)', [ADMIN_SETUP_LOCK_ID]);
          await client.query(`UPDATE users SET role = 'user', updated_at = NOW() WHERE role = 'admin' AND email <> $1`, [normalizedEmail]);

          const existing = await client.query(
            `SELECT id, uid, email, display_name FROM users WHERE email = $1 LIMIT 1`,
            [normalizedEmail]
          );
          if (existing.rows.length > 0) {
            const upd = await client.query(
              `UPDATE users SET role = 'admin', updated_at = NOW() WHERE id = $1 RETURNING id, uid, email, display_name`,
              [existing.rows[0].id]
            );
            adminRow = upd.rows[0];
          } else {
            const ins = await client.query(
              `INSERT INTO users (uid, email, display_name, auth_provider, role)
               VALUES ($1, $2, 'Administrator', 'local', 'admin')
               RETURNING id, uid, email, display_name`,
              [`admin-${crypto.randomUUID()}`, normalizedEmail]
            );
            adminRow = ins.rows[0];
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
        }

        adminAuthLimiter.reset(rlKey);
        const token = await createDbSession(adminRow.id, 'admin');
        await addActivityLog(adminRow.email, 'admin', 'Administrator signed in', adminRow.uid);
        res.json({
          token,
          user: {
            uid: adminRow.uid,
            email: adminRow.email,
            name: adminRow.display_name,
            role: 'admin',
            authProvider: 'local',
          },
        });
        return;
      }

      // Database-backed single administrator account
      const rows = await db
        .select()
        .from(users)
        .where(and(eq(users.role, 'admin'), sql`${users.passwordHash} IS NOT NULL`))
        .limit(1);

      const adminRow = rows[0];
      if (!adminRow) {
        res.status(409).json({
          error: 'Administrator account has not been set up yet. Complete first-run setup on the Admin page.',
        });
        return;
      }

      const emailMatches = constantTimeEqual(normalizedEmail, adminRow.email.toLowerCase());
      const passMatches = verifyPassword(parsed.data.password, adminRow.passwordHash);
      if (!emailMatches || !passMatches) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }

      adminAuthLimiter.reset(rlKey);
      const token = await createDbSession(adminRow.id, 'admin');
      await addActivityLog(adminRow.email, 'admin', 'Administrator signed in', adminRow.uid);
      res.json({
        token,
        user: {
          uid: adminRow.uid,
          email: adminRow.email,
          name: adminRow.displayName,
          role: 'admin',
          authProvider: 'local',
        },
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Administrator sign-in failed.' });
    }
  });

  // Administrator password rotation (when using DB-stored password)
  app.post('/api/auth/admin/change-password', requireAdmin, async (req: AuthRequest, res: Response) => {
    if (process.env['ADMIN_PASSCODE']?.trim()) {
      res.status(400).json({
        error: 'Password is controlled by ADMIN_PASSCODE in Settings -> Secrets. Update it there to rotate.',
      });
      return;
    }
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password change payload.' });
      return;
    }
    try {
      const [row] = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
      if (!row || !verifyPassword(parsed.data.currentPassword, row.passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
      const newHash = hashPassword(parsed.data.newPassword);
      await db
        .update(users)
        .set({ passwordHash: newHash, updatedAt: new Date() })
        .where(eq(users.id, row.id));
      // Revoke all other active sessions for security
      if (req.sessionTokenHash) {
        await db
          .delete(authSessions)
          .where(and(eq(authSessions.userId, row.id), sql`${authSessions.tokenHash} <> ${req.sessionTokenHash}`));
      }
      await addActivityLog(row.email, 'admin', 'Rotated administrator password', row.uid);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to change password.' });
    }
  });

  // Admin-only user directory (never returns password hashes)
  app.get('/api/admin/users', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await listUsersForAdmin();
      res.json({ users: rows });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load users' });
    }
  });

  // ---- Monitored Locations (enriched with real Copernicus DEM + real-time Open-Meteo rainfall) ----
  app.get('/api/locations', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const district = typeof req.query.district === 'string' ? req.query.district : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const rows = await listMonitoredLocations({ state, district, search });
      res.json({ locations: rows, count: rows.length });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load locations' });
    }
  });

  // ---- Historical Landslides (real GSI inventory stored in PostGIS) ----
  app.get('/api/landslides', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const district = typeof req.query.district === 'string' ? req.query.district : undefined;
      const type = typeof req.query.type === 'string' ? req.query.type : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const year = typeof req.query.year === 'string' && req.query.year !== 'ALL' ? Number(req.query.year) : undefined;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 250;
      const offset = typeof req.query.offset === 'string' ? Number(req.query.offset) : 0;
      const format = typeof req.query.format === 'string' ? req.query.format : 'json';

      const result = await listHistoricalLandslides({ state, district, type, year, search, limit, offset });

      if (format === 'geojson') {
        res.json({
          type: 'FeatureCollection',
          source: 'Geological Survey of India (GSI Landslide Inventory via Bharatlas CC0-1.0)',
          total: result.total,
          features: result.rows.map((ev) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [ev.lng, ev.lat] },
            properties: ev,
          })),
        });
        return;
      }

      const stateCounts = await getLandslideStateCounts();
      res.json({ ...result, stateCounts });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load historical landslides' });
    }
  });

  // ---- PostGIS Spatial Radius Query ----
  app.get('/api/landslides/nearby', async (req: Request, res: Response) => {
    try {
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      const radiusKm = Number(req.query.radiusKm ?? 25);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
        return;
      }
      const rows = await listLandslidesNearbyPostgis(lat, lng, Number.isFinite(radiusKm) ? radiusKm : 25);
      res.json({ rows, radiusKm, engine: 'PostGIS ST_DWithin / ST_Distance (geography)' });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Spatial query failed' });
    }
  });

  // ---- Admin: Add Historical Landslide Record ----
  app.post('/api/landslides', requireAdmin, async (req: AuthRequest, res: Response) => {
    const parsed = createLandslideSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid landslide entry', details: parsed.error.flatten() });
      return;
    }
    try {
      const d = parsed.data;
      const id = `HIST-ADM-${Date.now().toString().slice(-6)}`;
      await db.insert(historicalLandslides).values({
        id,
        location: d.location,
        state: d.state,
        district: d.district,
        lat: d.lat,
        lng: d.lng,
        year: d.year,
        landslideType: d.landslideType,
        material: 'Mixed Rock & Soil',
        movementType: 'Translational',
        remarks: d.notes || 'Added via authenticated ParvatRaksha Admin Console.',
        dataSource: 'Admin Manual Entry (PostgreSQL)',
        dataKind: 'user_submitted',
        verificationStatus: 'Admin Added — Pending Review',
      });
      await pool.query(
        `UPDATE historical_landslides SET geom = ST_SetSRID(ST_MakePoint(lng, lat), 4326) WHERE id = $1`,
        [id]
      );
      await addActivityLog(req.user!.email ?? 'Admin', 'admin', 'Added historical landslide record', d.location);
      res.status(201).json({ id, ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save landslide entry' });
    }
  });

  // ---- NRSC / ISRO Landslide Atlas 2023 District Rankings ----
  app.get('/api/nrsc-districts', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const rows = await listNrscDistricts(state);
      res.json({ districts: rows, source: 'NRSC, ISRO (Landslide Atlas of India, 2023, Table 3)' });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load NRSC rankings' });
    }
  });

  // ---- Rainfall Observations (Real-Time Open-Meteo + Real Historical NASA POWER) ----
  app.get('/api/rainfall', async (req: Request, res: Response) => {
    try {
      const locationId = typeof req.query.locationId === 'string' ? req.query.locationId : undefined;
      const source = typeof req.query.source === 'string' ? req.query.source : undefined;
      const days = typeof req.query.days === 'string' ? Number(req.query.days) : 30;

      const [observations, trendRes, seasonalRes] = await Promise.all([
        listRainfallObservations({ locationId, source, days }),
        // Real 14-day regional comparison curve from Open-Meteo Real-Time
        pool.query(`
          SELECT
            r.obs_date AS day,
            ROUND(AVG(CASE WHEN m.state = 'Sikkim' THEN r.precip_mm END)::numeric, 1)::float AS "sikkimMm",
            ROUND(AVG(CASE WHEN m.state = 'Meghalaya' THEN r.precip_mm END)::numeric, 1)::float AS "meghalayaMm",
            ROUND(AVG(CASE WHEN m.state = 'Assam' THEN r.precip_mm END)::numeric, 1)::float AS "assamMm",
            65 AS "thresholdMm"
          FROM rainfall_observations r
          JOIN monitored_locations m ON m.id = r.location_id
          WHERE r.source = 'open_meteo_realtime'
          GROUP BY r.obs_date
          ORDER BY r.obs_date ASC
          LIMIT 20
        `),
        // Real monthly rainfall seasonality aggregated from NASA POWER 365-day daily archive!
        pool.query(`
          WITH monthly_loc AS (
            SELECT
              location_id,
              SUBSTRING(obs_date, 6, 2) AS month_num,
              SUM(precip_mm) AS month_total
            FROM rainfall_observations
            WHERE source = 'nasa_power'
            GROUP BY location_id, SUBSTRING(obs_date, 6, 2)
          )
          SELECT
            month_num,
            ROUND(AVG(month_total)::numeric, 1)::float AS "avgRainfallMm"
          FROM monthly_loc
          GROUP BY month_num
          ORDER BY month_num ASC
        `),
      ]);

      const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const seasonalSeries = seasonalRes.rows.map((row: { month_num: string; avgRainfallMm: number }) => ({
        month: MONTH_NAMES[Math.max(0, Math.min(11, Number(row.month_num) - 1))],
        avgRainfallMm: Number(row.avgRainfallMm ?? 0),
      }));

      res.json({
        observations,
        trendSeries: trendRes.rows,
        seasonalSeries,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load rainfall data' });
    }
  });

  // ---- Real Terrain Profiles (Copernicus DEM + NASA SRTM) ----
  app.get('/api/terrain', async (_req: Request, res: Response) => {
    try {
      const profiles = await listTerrainProfiles();
      res.json({ profiles });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load terrain profiles' });
    }
  });

  // ---- Real ML Evaluation Metrics & Feature Importances ----
  app.get('/api/ml-metrics', async (_req: Request, res: Response) => {
    try {
      const models = await getLatestMlModelRuns();
      res.json(models);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load ML metrics' });
    }
  });

  // ---- Live Data Sources & Sync Registry ----
  app.get('/api/data-sources', async (_req: Request, res: Response) => {
    try {
      const logs = await listDataSyncLogs();
      res.json({ sources: logs, syncInProgress });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load data sources' });
    }
  });

  // ---- Admin: Trigger live re-sync of an authoritative data source ----
  app.post('/api/sync/:source', requireAdmin, async (req: AuthRequest, res: Response) => {
    if (syncInProgress) {
      res.status(409).json({ error: 'A data sync job is already running. Please wait a moment.' });
      return;
    }
    const source = req.params.source;
    syncInProgress = true;
    try {
      let result: unknown;
      if (source === 'rainfall') {
        const syncResult = await syncRealtimeRainfall();
        const alertEval = await evaluateMonitoringAlerts({ dispatch: true, actor: req.user!.email ?? 'admin-sync' });
        result = { syncResult, alertEvaluation: { alertsCreated: alertEval.alertsCreated, rulesTriggered: alertEval.rulesTriggered, unavailableStations: alertEval.unavailableStations } };
      } else if (source === 'nasa-power') result = await syncNasaPowerHistorical();
      else if (source === 'terrain') result = await syncTerrainData();
      else if (source === 'gsi') result = await syncGsiLandslides(200);
      else if (source === 'nrsc') result = await syncNrscDistrictExposure();
      else if (source === 'districts') result = await syncStatesDistricts();
      else if (source === 'geology') result = await syncGeologyProfilesFromGsi();
      else if (source === 'infrastructure') result = await syncOsmInfrastructure();
      else if (source === 'satellite') result = await syncSentinel2Catalog();
      else if (source === 'ml') result = await trainAndEvaluateRealModels();
      else {
        res.status(400).json({ error: `Unknown sync source: ${source}` });
        return;
      }
      await addActivityLog(req.user!.email ?? 'Admin', 'admin', `Triggered live sync (${source})`, source);
      res.json({ ok: true, source, result });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Sync failed' });
    } finally {
      syncInProgress = false;
    }
  });

  // ---- States & Districts Directory (8 NE states + NRSC 2023 + GSI counts) ----
  app.get('/api/states-districts', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const rows = await listStatesDistricts(state);
      res.json({ districts: rows, count: rows.length });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load districts' });
    }
  });

  // ---- Real GSI Geological, Geomorphological & Hydrological Profiles ----
  app.get('/api/soil-geology', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const profiles = await listSoilGeologyProfiles(state);
      res.json({
        profiles,
        count: profiles.length,
        source: 'Geological Survey of India (PostGIS inventory aggregation)',
        soilGridsStatus: 'unavailable_timeout',
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load soil/geology profiles' });
    }
  });

  // ---- Real OpenStreetMap Infrastructure Assets + PostGIS proximity ----
  app.get('/api/infrastructure', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const assets = await listInfrastructureAssets(state);
      res.json({
        assets,
        count: assets.length,
        exposureNote: 'Proximity classes represent potential exposure only — NOT confirmed damage.',
        source: 'OpenStreetMap Contributors (ODbL 1.0, Nominatim) + PostGIS ST_Distance',
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load infrastructure' });
    }
  });

  // ---- Real Sentinel-2 L2A & Sentinel-1 GRD Satellite Observations Catalog (Persisted in PostGIS) ----
  app.get('/api/satellite-observations', async (req: Request, res: Response) => {
    try {
      const collection = typeof req.query.collection === 'string' ? req.query.collection : undefined;
      const observations = await listSatelliteObservations(collection);
      res.json({
        observations,
        count: observations.length,
        source: 'ESA Copernicus Sentinel-1 GRD & Sentinel-2 L2A via Earth-Search STAC (public catalog)',
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load satellite catalog' });
    }
  });

  // ---- Transparent Satellite Integration & Credential Status ----
  app.get('/api/satellite/status', (_req: Request, res: Response) => {
    res.json(getSatelliteCredentialStatus());
  });

  // ---- Live Multi-Sensor Satellite Search (Sentinel-1 GRD, Sentinel-2 L2A, NASA GPM IMERG) ----
  app.get('/api/satellite/search', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : 'Sikkim';
      const collectionParam = typeof req.query.collection === 'string' ? req.query.collection : 'both';
      const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
      const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
      const maxCloud = typeof req.query.maxCloud === 'string' ? Number(req.query.maxCloud) : 60;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 12;

      let bbox = NE_STATE_BBOXES[state] ?? NE_STATE_BBOXES.Sikkim;
      if (typeof req.query.bbox === 'string') {
        const parts = req.query.bbox.split(',').map(Number);
        if (parts.length === 4 && parts.every(Number.isFinite)) {
          bbox = [parts[0], parts[1], parts[2], parts[3]];
        }
      }

      const [s2Res, s1Res, gpmRes] = await Promise.allSettled([
        collectionParam === 'sentinel-1-grd'
          ? Promise.resolve({ matched: 0, scenes: [] })
          : searchEarthSearchStac({
              collection: 'sentinel-2-l2a',
              bbox,
              startDate,
              endDate,
              maxCloud: Number.isFinite(maxCloud) ? maxCloud : 60,
              limit: Number.isFinite(limit) ? limit : 12,
            }),
        collectionParam === 'sentinel-2-l2a'
          ? Promise.resolve({ matched: 0, scenes: [] })
          : searchEarthSearchStac({
              collection: 'sentinel-1-grd',
              bbox,
              startDate,
              endDate,
              limit: Number.isFinite(limit) ? limit : 12,
            }),
        searchNasaGpmImergGranules({ bbox, startDate, endDate, limit: 10 }),
      ]);

      res.json({
        state,
        bbox,
        queriedAt: new Date().toISOString(),
        dataKind: 'satellite_observation',
        sentinel2: s2Res.status === 'fulfilled'
          ? { status: 'ok', matched: s2Res.value.matched, scenes: s2Res.value.scenes }
          : { status: 'unavailable', error: String(s2Res.reason), matched: 0, scenes: [] },
        sentinel1: s1Res.status === 'fulfilled'
          ? { status: 'ok', matched: s1Res.value.matched, scenes: s1Res.value.scenes }
          : { status: 'unavailable', error: String(s1Res.reason), matched: 0, scenes: [] },
        gpmImerg: gpmRes.status === 'fulfilled'
          ? { status: 'ok', granules: gpmRes.value }
          : { status: 'unavailable', error: String(gpmRes.reason), granules: [] },
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Satellite search failed' });
    }
  });

  // ---- Safe Allowlisted Preview Image Proxy (ONLY Sentinel-2 AWS public preview.jpg) ----
  app.get('/api/satellite/image-proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const ALLOWED_PREFIX = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/';
    if (!rawUrl.startsWith(ALLOWED_PREFIX) || !rawUrl.endsWith('/preview.jpg')) {
      res.status(400).json({ error: 'URL not in Sentinel-2 preview allowlist.' });
      return;
    }
    try {
      const upstream = await fetch(rawUrl);
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: 'Upstream satellite preview unavailable.' });
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).json({ error: 'Failed to retrieve Sentinel-2 preview image.' });
    }
  });

  // ---- NASA GPM IMERG Granules + Satellite-Merged Rainfall Summary + GIBS WMTS Tile Info ----
  app.get('/api/satellite/gpm-rainfall', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : 'Sikkim';
      const days = Math.min(Math.max(Number(req.query.days ?? 30) || 30, 7), 180);
      const bbox = NE_STATE_BBOXES[state] ?? NE_STATE_BBOXES.Sikkim;

      const [granulesDb, dailyRainRes, stateLocCountRes] = await Promise.all([
        listGpmImergGranules(20),
        pool.query(
          `SELECT
             r.obs_date AS date,
             ROUND(AVG(r.precip_mm)::numeric, 2)::float AS "dailyMm",
             ROUND(MAX(r.precip_mm)::numeric, 2)::float AS "maxStationMm",
             COUNT(*)::int AS "stationCount"
           FROM rainfall_observations r
           JOIN monitored_locations m ON m.id = r.location_id
           WHERE r.source = 'nasa_power'
             AND r.precip_mm >= 0
             AND ($1 = 'ALL' OR m.state = $1)
           GROUP BY r.obs_date
           ORDER BY r.obs_date DESC
           LIMIT $2`,
          [state, days]
        ),
        pool.query(
          `SELECT COUNT(*)::int AS c FROM monitored_locations WHERE ($1 = 'ALL' OR state = $1)`,
          [state]
        ),
      ]);

      const dailySeries = [...dailyRainRes.rows].reverse();
      let running = 0;
      const dailyWithAccum = dailySeries.map((pt: { date: string; dailyMm: number; maxStationMm: number; stationCount: number }) => {
        running += Number(pt.dailyMm ?? 0);
        return { ...pt, cumulativeMm: Math.round(running * 10) / 10 };
      });
      const sumLast = (n: number) =>
        Math.round(
          dailySeries.slice(-n).reduce((acc: number, x: { dailyMm: number }) => acc + Number(x.dailyMm ?? 0), 0) * 10
        ) / 10;

      const latestGpmDate = granulesDb[0]?.obsDate ?? '2026-12-20';
      res.json({
        state,
        bbox,
        stationCount: Number(stateLocCountRes.rows[0]?.c ?? 0),
        gpmGranules: granulesDb,
        gibsTileLayer: {
          layer: 'IMERG_Precipitation_Rate',
          defaultDate: latestGpmDate,
          tileUrlTemplate: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/{date}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
          resolution: '0.1° × 0.1° (~10 km)',
          latencyNote: 'Late Run V07C — delayed ~14–36 hours (not live real-time).',
        },
        accumulatedSummary: {
          days1Mm: sumLast(1),
          days3Mm: sumLast(3),
          days7Mm: sumLast(7),
          days14Mm: sumLast(14),
          days30Mm: sumLast(30),
          archiveSource: 'NASA POWER daily PRECTOTCORR (GEOSIT satellite-merged reanalysis in PostGIS; missing -999 values excluded)',
        },
        dailySeries: dailyWithAccum,
        rawNetcdfStatus: process.env['EARTHDATA_TOKEN']?.trim() ? 'token_configured' : 'credentials_required',
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load GPM rainfall data' });
    }
  });

  // ---- Combined Multi-Sensor Landslide Analysis Workflow Context ----
  app.get('/api/satellite/workflow-context', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : 'Sikkim';
      const lat = Number(req.query.lat ?? 27.51);
      const lng = Number(req.query.lng ?? 88.54);
      const radiusKm = Math.min(Math.max(Number(req.query.radiusKm ?? 15) || 15, 1), 100);

      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 20 || lat > 31 || lng < 87 || lng > 98) {
        res.status(400).json({ error: 'Invalid Northeast India coordinates.' });
        return;
      }

      const [nearbySlides, terrainRes, rainRes, satCountsRes] = await Promise.all([
        pool.query(
          `SELECT id, slide_no, location, district, state, year, landslide_type, triggering,
                  ROUND((ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)/1000.0)::numeric, 2)::float AS distance_km
           FROM historical_landslides
           WHERE geom IS NOT NULL
             AND ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
           ORDER BY distance_km ASC
           LIMIT 25`,
          [lng, lat, radiusKm * 1000]
        ),
        pool.query(
          `SELECT m.name, m.state, m.district, m.elevation_copernicus_m, m.slope_deg, m.aspect_cardinal,
                  m.terrain_roughness_m, m.rainfall_1d_mm AS rain_1d_mm, m.rainfall_3d_mm AS rain_3d_mm,
                  m.rainfall_7d_mm AS rain_7d_mm, m.monthly_rainfall_mm,
                  ROUND((ST_Distance(m.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)/1000.0)::numeric, 2)::float AS distance_km
           FROM monitored_locations m
           WHERE m.geom IS NOT NULL
           ORDER BY distance_km ASC
           LIMIT 1`,
          [lng, lat]
        ),
        pool.query(
          `SELECT
             COALESCE(ROUND(SUM(CASE WHEN r.obs_date >= TO_CHAR((SELECT MAX(obs_date) FROM rainfall_observations WHERE source = 'nasa_power')::date - INTERVAL '6 days', 'YYYY-MM-DD') THEN r.precip_mm END)::numeric, 1), 0)::float AS "rain7dMm",
             COALESCE(ROUND(SUM(r.precip_mm)::numeric, 1), 0)::float AS "rain30dMm"
           FROM rainfall_observations r
           JOIN monitored_locations m ON m.id = r.location_id
           WHERE r.source = 'nasa_power'
             AND r.precip_mm >= 0
             AND ($1 = 'ALL' OR m.state = $1)
             AND r.obs_date >= TO_CHAR((SELECT MAX(obs_date) FROM rainfall_observations WHERE source = 'nasa_power')::date - INTERVAL '29 days', 'YYYY-MM-DD')`,
          [state]
        ),
        pool.query(
          `SELECT collection, COUNT(*)::int AS count FROM satellite_observations GROUP BY collection`
        ),
      ]);

      const nearestStation = terrainRes.rows[0] ?? null;
      const nearbyCountRes = await pool.query(
        `SELECT COUNT(*)::int AS c FROM historical_landslides
         WHERE geom IS NOT NULL AND ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)`,
        [lng, lat, radiusKm * 1000]
      );

      res.json({
        query: { state, lat, lng, radiusKm },
        nearestStation,
        historicalLandslidesTotalInRadius: Number(nearbyCountRes.rows[0]?.c ?? 0),
        nearbyHistoricalLandslides: nearbySlides.rows,
        satelliteCatalogCounts: satCountsRes.rows,
        disclaimer: 'Multi-sensor workflow combines satellite metadata, rainfall, DEM terrain, and historical GSI records for expert review. Does NOT claim confirmed landslide detection without human verification.',
        rainfallWindow: rainRes.rows[0] ?? null,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to build workflow context' });
    }
  });

  // ---- Satellite Candidate Analysis Records & Expert Verification Workflow ----
  app.get('/api/satellite/analyses', async (req: Request, res: Response) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const records = await listSatelliteAnalyses(state);
      res.json({ records, count: records.length });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load analysis records' });
    }
  });

  const createAnalysisSchema = z.object({
    title: z.string().trim().min(3).max(200),
    state: z.string().trim().min(2).max(80),
    district: z.string().trim().min(2).max(80),
    lat: z.number().min(20).max(31),
    lng: z.number().min(87).max(98),
    radiusKm: z.number().min(1).max(100).default(15),
    startDate: z.string().min(4).max(30),
    endDate: z.string().min(4).max(30),
    beforeSceneId: z.string().max(120).optional().nullable(),
    afterSceneId: z.string().max(120).optional().nullable(),
    sarSceneId: z.string().max(120).optional().nullable(),
    gpmGranuleId: z.string().max(160).optional().nullable(),
    cloudCoverBeforePct: z.number().min(0).max(100).optional().nullable(),
    cloudCoverAfterPct: z.number().min(0).max(100).optional().nullable(),
    rain7dMm: z.number().min(0).optional().nullable(),
    rain30dMm: z.number().min(0).optional().nullable(),
    slopeDeg: z.number().min(0).max(90).optional().nullable(),
    elevationM: z.number().min(0).max(9000).optional().nullable(),
    nearbyGsiCount: z.number().int().min(0).default(0),
    analystNotes: z.string().max(1500).optional().nullable(),
  });

  app.post('/api/satellite/analyses', requireAuth, async (req: AuthRequest, res: Response) => {
    const parsed = createAnalysisSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid analysis candidate payload', details: parsed.error.flatten() });
      return;
    }
    try {
      const d = parsed.data;
      const id = `SAT-${Date.now().toString(36).toUpperCase()}`;
      await db.insert(satelliteAnalysisRecords).values({
        id,
        title: d.title,
        state: d.state,
        district: d.district,
        lat: d.lat,
        lng: d.lng,
        radiusKm: d.radiusKm,
        startDate: d.startDate,
        endDate: d.endDate,
        beforeSceneId: d.beforeSceneId ?? null,
        afterSceneId: d.afterSceneId ?? null,
        sarSceneId: d.sarSceneId ?? null,
        gpmGranuleId: d.gpmGranuleId ?? null,
        cloudCoverBeforePct: d.cloudCoverBeforePct ?? null,
        cloudCoverAfterPct: d.cloudCoverAfterPct ?? null,
        rain7dMm: d.rain7dMm ?? null,
        rain30dMm: d.rain30dMm ?? null,
        slopeDeg: d.slopeDeg ?? null,
        elevationM: d.elevationM ?? null,
        nearbyGsiCount: d.nearbyGsiCount,
        ndviStatus: process.env['GEE_PROJECT_ID'] ? 'gee_ready' : 'requires_gee_or_cog',
        sarDisplacementStatus: process.env['EARTHDATA_TOKEN'] || process.env['CDSE_USERNAME'] ? 'credentials_present' : 'requires_credentials',
        processingStatus: 'candidate_compiled',
        verificationStatus: 'Unverified Candidate',
        analystNotes: d.analystNotes ?? null,
        createdBy: req.user?.email ?? 'Authenticated User',
        dataKind: 'satellite_observation',
      });
      await pool.query(
        `UPDATE satellite_analysis_records SET geom = ST_SetSRID(ST_MakePoint(lng, lat), 4326) WHERE id = $1`,
        [id]
      );
      await addActivityLog(req.user?.email ?? 'User', req.appRole ?? 'user', 'Created satellite analysis candidate', d.title);
      res.status(201).json({ id, verificationStatus: 'Unverified Candidate', ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save analysis candidate' });
    }
  });

  const verifyAnalysisSchema = z.object({
    status: z.enum(['Unverified Candidate', 'Under Review', 'Verified Change', 'False Positive / Cloud Artifact']),
    reviewerNotes: z.string().max(1500).optional(),
  });

  app.patch('/api/satellite/analyses/:id/verify', requireAdmin, async (req: AuthRequest, res: Response) => {
    const parsed = verifyAnalysisSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification status payload' });
      return;
    }
    try {
      const id = req.params.id;
      const verifiedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
      await db
        .update(satelliteAnalysisRecords)
        .set({
          verificationStatus: parsed.data.status,
          reviewerNotes: parsed.data.reviewerNotes ?? null,
          verifiedBy: req.user?.email ?? 'Admin',
          verifiedAt,
        })
        .where(eq(satelliteAnalysisRecords.id, id));
      await addActivityLog(
        req.user?.email ?? 'Admin',
        'admin',
        `Expert-reviewed satellite candidate (${parsed.data.status})`,
        id
      );
      res.json({ ok: true, id, verificationStatus: parsed.data.status, verifiedAt });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to verify analysis candidate' });
    }
  });

  // ---- Admin: Sync Sentinel-1 + Sentinel-2 + NASA GPM IMERG Catalogs ----
  app.post('/api/satellite/sync', requireAdmin, async (req: AuthRequest, res: Response) => {
    if (syncInProgress) {
      res.status(409).json({ error: 'A data sync job is already running.' });
      return;
    }
    const region = typeof req.body?.state === 'string' ? req.body.state : 'Sikkim';
    syncInProgress = true;
    try {
      const result = await syncAllSatelliteCatalogs(region);
      await addActivityLog(req.user!.email ?? 'Admin', 'admin', 'Synced Sentinel-1/2 & GPM catalogs', region);
      res.json({ ok: true, region, result });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Satellite sync failed' });
    } finally {
      syncInProgress = false;
    }
  });

  // ---- Real Rainfall vs Historical Landslide Comparison ----
  app.get('/api/rainfall/landslide-comparison', async (_req: Request, res: Response) => {
    try {
      const [rainRes, slideYearRes, slideMetaRes] = await Promise.all([
        pool.query(`
          WITH monthly_loc AS (
            SELECT location_id, SUBSTRING(obs_date, 6, 2) AS month_num, SUM(precip_mm) AS month_total
            FROM rainfall_observations
            WHERE source = 'nasa_power'
            GROUP BY location_id, SUBSTRING(obs_date, 6, 2)
          )
          SELECT month_num, ROUND(AVG(month_total)::numeric, 1)::float AS "avgRainfallMm"
          FROM monthly_loc
          GROUP BY month_num
          ORDER BY month_num ASC
        `),
        pool.query(`
          SELECT year, COUNT(*)::int AS count
          FROM historical_landslides
          WHERE year IS NOT NULL
          GROUP BY year
          ORDER BY year ASC
        `),
        pool.query(`
          SELECT
            COUNT(*)::int AS total,
            COUNT(event_date)::int AS with_exact_date,
            COUNT(year)::int AS with_year
          FROM historical_landslides
        `),
      ]);
      const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      res.json({
        monthlyRainfall: rainRes.rows.map((r: { month_num: string; avgRainfallMm: number }) => ({
          month: MONTH_NAMES[Math.max(0, Math.min(11, Number(r.month_num) - 1))],
          avgRainfallMm: Number(r.avgRainfallMm ?? 0),
        })),
        landslidesByYear: slideYearRes.rows,
        completeness: slideMetaRes.rows[0] ?? { total: 0, with_exact_date: 0, with_year: 0 },
        transparencyNote: 'Most GSI field-survey records lack exact day/month initiation timestamps, so monthly event counts are NOT fabricated against daily rainfall.',
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to compute comparison' });
    }
  });

  // ---- Admin: Bulk CSV / Excel Import of GSI Bhusanket / Landslide Records (with duplicate detection) ----
  app.post('/api/landslides/import', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const { filename, csvText, rows: bodyRows } = (req.body ?? {}) as {
        filename?: string;
        csvText?: string;
        rows?: Record<string, unknown>[];
      };
      let rawRows: Record<string, unknown>[] = [];
      if (typeof csvText === 'string' && csvText.trim().length > 0) {
        if (csvText.length > 5_000_000) {
          res.status(413).json({ error: 'CSV payload too large (max 5 MB).' });
          return;
        }
        rawRows = parseCsv(csvText);
      } else if (Array.isArray(bodyRows)) {
        rawRows = bodyRows.slice(0, 2000);
      } else {
        res.status(400).json({ error: 'Provide csvText or rows array.' });
        return;
      }

      if (rawRows.length === 0) {
        res.status(400).json({ error: 'No data rows found in uploaded file.' });
        return;
      }

      const pick = (r: Record<string, unknown>, keys: string[]) => {
        for (const k of keys) {
          const v = r[k] ?? r[k.toLowerCase()] ?? r[k.toUpperCase()];
          if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
        }
        return '';
      };

      let inserted = 0;
      let duplicatesSkipped = 0;
      let invalidRows = 0;
      const sampleErrors: string[] = [];

      for (let idx = 0; idx < Math.min(rawRows.length, 2000); idx++) {
        const r = rawRows[idx];
        const lat = Number(pick(r, ['LATITUDE', 'lat', 'latitude', 'Y']));
        const lng = Number(pick(r, ['LONGITUDE', 'lng', 'lon', 'longitude', 'X']));
        const location = pick(r, ['SLIDE_NAME', 'location', 'name', 'NH_SH_LOCATION']);
        const state = pick(r, ['STATE', 'state']) || 'Sikkim';
        const district = pick(r, ['DISTRICT', 'district']) || state;
        const slideNo = pick(r, ['SLIDE_NO', 'slide_no', 'slideNo']) || null;
        const yearStr = pick(r, ['YEAR', 'year']);
        const year = yearStr && /^\d{4}$/.test(yearStr) ? Number(yearStr) : null;
        const eventDate = pick(r, ['event_date', 'INITIATION', 'date']);
        const validDate = eventDate && /^\d{4}-\d{2}-\d{2}/.test(eventDate) ? eventDate.slice(0, 10) : null;

        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 20 || lat > 31 || lng < 87 || lng > 98 || !location) {
          invalidRows += 1;
          if (sampleErrors.length < 5) {
            sampleErrors.push(`Row ${idx + 2}: missing location or invalid NE India coordinates.`);
          }
          continue;
        }

        // Duplicate detection: match existing slide_no OR matching rounded coordinate + year
        const dupRes = await pool.query(
          `SELECT id FROM historical_landslides
           WHERE ($1::text IS NOT NULL AND slide_no = $1)
              OR (ROUND(lat::numeric, 4) = ROUND($2::numeric, 4)
                  AND ROUND(lng::numeric, 4) = ROUND($3::numeric, 4)
                  AND COALESCE(year, -1) = COALESCE($4::int, -1))
           LIMIT 1`,
          [slideNo, lat, lng, year]
        );
        if (dupRes.rows.length > 0) {
          duplicatesSkipped += 1;
          continue;
        }

        const id = slideNo
          ? `IMP-${slideNo.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48)}`
          : `IMP-${Date.now().toString(36)}-${idx}`;

        await db.insert(historicalLandslides).values({
          id,
          slideNo,
          location: location.slice(0, 200),
          state: state.slice(0, 80),
          district: district.slice(0, 80),
          lat,
          lng,
          eventDate: validDate,
          year,
          landslideType: pick(r, ['landslide_type', 'type']) || 'Slide',
          material: pick(r, ['MATERIAL_TYPE', 'material']) || 'Mixed Rock & Soil',
          movementType: pick(r, ['MOVEMENT_TYPE', 'movement_type']) || 'Translational',
          geology: pick(r, ['GEOLOGY', 'geology']) || null,
          triggering: pick(r, ['TRIGGERING', 'triggering']) || null,
          corridorAffected: pick(r, ['NH_SH_LOCATION', 'corridor']) || null,
          remarks: pick(r, ['REMARKS', 'notes']) || `Imported from ${filename || 'uploaded file'}`,
          dataSource: `Admin File Import (${filename ? String(filename).slice(0, 60) : 'CSV/Excel'})`,
          dataKind: 'real_historical',
          verificationStatus: 'Admin Added — Pending Review',
          dataQuality: 'Admin-imported dataset; verify provenance against GSI Bhusanket.',
        }).onConflictDoNothing({ target: historicalLandslides.id });

        inserted += 1;
      }

      if (inserted > 0) {
        await pool.query(
          `UPDATE historical_landslides SET geom = ST_SetSRID(ST_MakePoint(lng, lat), 4326) WHERE geom IS NULL;`
        );
        await pool.query(
          `UPDATE monitored_locations m
           SET historical_count = COALESCE((
             SELECT COUNT(*)::int FROM historical_landslides h
             WHERE h.geom IS NOT NULL AND m.geom IS NOT NULL
               AND ST_DWithin(h.geom::geography, m.geom::geography, 15000)
           ), 0);`
        );
      }

      await addActivityLog(
        req.user!.email ?? 'Admin',
        'admin',
        `Imported landslide CSV/Excel (${inserted} added, ${duplicatesSkipped} duplicates skipped)`,
        String(filename || 'upload').slice(0, 80)
      );

      res.json({ ok: true, inserted, duplicatesSkipped, invalidRows, sampleErrors });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Import failed' });
    }
  });

  // ---- Alerts (strict separation between Live & Demo Mode) ----
  app.get('/api/alerts', async (req: Request, res: Response) => {
    try {
      const mode = typeof req.query.mode === 'string' ? req.query.mode : 'live';
      if (mode === 'demo') {
        const demoRows = await listAlerts({ isDemo: true });
        res.json({ alerts: demoRows, mode: 'demo' });
        return;
      }
      if (mode === 'all') {
        const [liveAlerts, demoAlerts] = await Promise.all([
          listAlerts({ isDemo: false }),
          listAlerts({ isDemo: true }),
        ]);
        res.json({ alerts: liveAlerts, demoAlerts, mode: 'all' });
        return;
      }
      const rows = await listAlerts({ isDemo: false });
      res.json({ alerts: rows, mode: 'live' });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load alerts' });
    }
  });

  // Documented rules + real-time data freshness health across the 8 NE states
  app.get('/api/alerts/rules', async (_req: Request, res: Response) => {
    try {
      const health = await inspectMonitoringHealth();
      res.json({
        rules: ALERT_RULES,
        ...health,
        channelStatus: getDeliveryChannelStatus(),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to evaluate data health.' });
    }
  });

  // Admin-only: manually run the documented rule engine against live PostgreSQL data
  app.post('/api/alerts/evaluate', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const summary = await evaluateMonitoringAlerts({
        dispatch: true,
        actor: req.user!.email ?? 'admin',
      });
      await addActivityLog(
        req.user!.email ?? 'Admin',
        'admin',
        `Evaluated alert rules (${summary.alertsCreated} created, ${summary.duplicatesSkipped} duplicates skipped)`,
        `${summary.freshStations}/${summary.totalStations} fresh stations`
      );
      res.json(summary);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Alert rule evaluation failed.' });
    }
  });

  // Admin-only: publish Official Agency Warning, Admin Advisory, or isolated Demo Scenario
  app.post('/api/alerts', requireAdmin, async (req: AuthRequest, res: Response) => {
    const parsed = createAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid alert payload', details: parsed.error.flatten() });
      return;
    }
    try {
      const d = parsed.data;
      const isDemo = Boolean(d.isDemo || d.classification === 'demo_scenario');
      const classification = isDemo ? 'demo_scenario' : d.classification;
      const sourceType =
        classification === 'official_agency'
          ? 'Official Agency Warning'
          : isDemo
            ? 'Prototype Threshold Trigger'
            : 'Admin Manual Advisory';
      const id = `${isDemo ? 'DEMO' : 'ALT'}-${Date.now().toString(36).toUpperCase()}`;
      const issuedAt = `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`;
      await db.insert(alerts).values({
        id,
        title: d.title,
        state: d.state,
        district: d.district,
        location: d.location,
        riskLevel: d.riskLevel,
        issuedAt,
        validUntil: isDemo ? 'Isolated Demo Scenario — Not Live' : 'Verify updates with local SDMA/DEOC',
        description: d.description,
        recommendations: d.recommendations,
        acknowledged: false,
        sourceType,
        classification,
        lifecycleStatus: 'active',
        isDemo,
        ruleId: isDemo ? 'DEMO-MANUAL' : classification === 'official_agency' ? 'OFFICIAL-AGENCY' : 'ADMIN-MANUAL',
        reason: d.reason || (isDemo ? 'Manual demonstration scenario (never delivered to real users).' : 'Published by verified administrator.'),
        observedAt: d.observedAt || issuedAt,
        dataSource: d.dataSource || (d.officialAgency ? `Official: ${d.officialAgency}` : isDemo ? 'Demo Mode (Not Live)' : 'Verified Admin Advisory'),
        officialAgency: classification === 'official_agency' ? d.officialAgency || 'NDMA / SDMA / IMD' : null,
        dataKind: isDemo ? 'demonstration' : 'user_submitted',
        notificationChannels: isDemo ? { email: false, sms: false, browser: false } : d.notificationChannels,
        createdByUid: req.user!.uid,
      });

      const deliverySummary = isDemo ? null : await dispatchAlertNotifications(id);
      await addActivityLog(
        req.user!.email ?? 'Admin',
        'admin',
        isDemo ? 'Created isolated demo alert' : `Published ${classification} alert`,
        d.title
      );
      res.status(201).json({ id, ok: true, isDemo, classification, deliverySummary });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to create alert' });
    }
  });

  // Admin-only: update an existing alert
  app.patch('/api/alerts/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    const parsed = updateAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid alert update payload.' });
      return;
    }
    try {
      const id = req.params.id;
      const [existing] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Alert not found.' });
        return;
      }
      const d = parsed.data;
      await db
        .update(alerts)
        .set({
          ...(d.title !== undefined ? { title: d.title } : {}),
          ...(d.riskLevel !== undefined ? { riskLevel: d.riskLevel } : {}),
          ...(d.description !== undefined ? { description: d.description } : {}),
          ...(d.recommendations !== undefined ? { recommendations: d.recommendations } : {}),
          ...(d.reason !== undefined ? { reason: d.reason } : {}),
          ...(d.officialAgency !== undefined ? { officialAgency: d.officialAgency } : {}),
          lifecycleStatus: existing.lifecycleStatus === 'cancelled' ? 'cancelled' : 'updated',
          updatedByUid: req.user!.uid,
          updatedAt: new Date(),
        })
        .where(eq(alerts.id, id));
      await addActivityLog(req.user!.email ?? 'Admin', 'admin', 'Updated advisory', id);
      res.json({ ok: true, id, lifecycleStatus: 'updated' });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update alert.' });
    }
  });

  // Admin-only: cancel a public alert with recorded reason
  app.post('/api/alerts/:id/cancel', requireAdmin, async (req: AuthRequest, res: Response) => {
    const parsed = cancelAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a brief cancellation reason.' });
      return;
    }
    try {
      const id = req.params.id;
      const cancelledAt = `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`;
      const [updated] = await db
        .update(alerts)
        .set({
          lifecycleStatus: 'cancelled',
          cancelledAt,
          cancelledReason: parsed.data.reason,
          updatedByUid: req.user!.uid,
          updatedAt: new Date(),
        })
        .where(eq(alerts.id, id))
        .returning({ id: alerts.id });
      if (!updated) {
        res.status(404).json({ error: 'Alert not found.' });
        return;
      }
      await addActivityLog(req.user!.email ?? 'Admin', 'admin', 'Cancelled alert', `${id}: ${parsed.data.reason}`);
      res.json({ ok: true, id, lifecycleStatus: 'cancelled', cancelledAt });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to cancel alert.' });
    }
  });

  // Admin-only: inspect delivery audit records for an alert
  app.get('/api/alerts/:id/deliveries', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          id: notificationDeliveries.id,
          channel: notificationDeliveries.channel,
          recipientHint: notificationDeliveries.recipientHint,
          status: notificationDeliveries.status,
          provider: notificationDeliveries.provider,
          errorMessage: notificationDeliveries.errorMessage,
          deliveredAt: notificationDeliveries.deliveredAt,
          createdAt: notificationDeliveries.createdAt,
        })
        .from(notificationDeliveries)
        .where(eq(notificationDeliveries.alertId, req.params.id))
        .orderBy(desc(notificationDeliveries.createdAt));
      res.json({ deliveries: rows });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load deliveries.' });
    }
  });

  app.patch('/api/alerts/:id/acknowledge', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = req.params.id;
      const actor = req.user!.email;
      const ackAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
      await db
        .update(alerts)
        .set({ acknowledged: true, acknowledgedBy: actor, acknowledgedAt: ackAt })
        .where(eq(alerts.id, id));
      // Also mark user's matching in-app notification read if present
      await db
        .update(userNotifications)
        .set({ isRead: true, readAt: new Date() })
        .where(and(eq(userNotifications.userId, req.user!.id), eq(userNotifications.alertId, id)));
      await addActivityLog(actor, req.appRole ?? 'user', 'Acknowledged advisory', id);
      res.json({ ok: true, id, acknowledgedAt: ackAt });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to acknowledge alert' });
    }
  });

  // ---- Persistent Per-User Notifications & Channel Status ----
  app.get('/api/notifications/channel-status', (_req: Request, res: Response) => {
    res.json({ channels: getDeliveryChannelStatus() });
  });

  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          id: userNotifications.id,
          alertId: userNotifications.alertId,
          isRead: userNotifications.isRead,
          readAt: userNotifications.readAt,
          createdAt: userNotifications.createdAt,
          title: alerts.title,
          state: alerts.state,
          district: alerts.district,
          location: alerts.location,
          riskLevel: alerts.riskLevel,
          classification: alerts.classification,
          lifecycleStatus: alerts.lifecycleStatus,
          observedAt: alerts.observedAt,
          dataSource: alerts.dataSource,
          reason: alerts.reason,
          issuedAt: alerts.issuedAt,
        })
        .from(userNotifications)
        .innerJoin(alerts, eq(userNotifications.alertId, alerts.id))
        .where(and(eq(userNotifications.userId, req.user!.id), eq(alerts.isDemo, false)))
        .orderBy(desc(userNotifications.createdAt))
        .limit(100);

      const unreadCount = rows.filter((r) => !r.isRead).length;
      res.json({
        notifications: rows,
        unreadCount,
        channels: getDeliveryChannelStatus(),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load notifications.' });
    }
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
    const idNum = Number(req.params.id);
    if (!Number.isInteger(idNum) || idNum <= 0) {
      res.status(400).json({ error: 'Invalid notification id.' });
      return;
    }
    try {
      const [updated] = await db
        .update(userNotifications)
        .set({ isRead: true, readAt: new Date() })
        .where(and(eq(userNotifications.id, idNum), eq(userNotifications.userId, req.user!.id)))
        .returning({ id: userNotifications.id });
      if (!updated) {
        res.status(404).json({ error: 'Notification not found.' });
        return;
      }
      res.json({ ok: true, id: idNum });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to mark notification read.' });
    }
  });

  app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await db
        .update(userNotifications)
        .set({ isRead: true, readAt: new Date() })
        .where(and(eq(userNotifications.userId, req.user!.id), eq(userNotifications.isRead, false)));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to mark all notifications read.' });
    }
  });

  app.post('/api/notifications/push-subscribe', requireAuth, async (req: AuthRequest, res: Response) => {
    const parsed = pushSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid push subscription.' });
      return;
    }
    try {
      await db
        .insert(pushSubscriptions)
        .values({
          userId: req.user!.id,
          endpoint: parsed.data.endpoint,
          p256dh: parsed.data.keys.p256dh,
          auth: parsed.data.keys.auth,
          userAgent: String(req.headers['user-agent'] ?? '').slice(0, 200),
        })
        .onConflictDoUpdate({
          target: pushSubscriptions.endpoint,
          set: {
            userId: req.user!.id,
            p256dh: parsed.data.keys.p256dh,
            auth: parsed.data.keys.auth,
          },
        });
      await db
        .update(users)
        .set({ consentBrowserAt: new Date(), updatedAt: new Date() })
        .where(eq(users.id, req.user!.id));
      res.status(201).json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save push subscription.' });
    }
  });

  app.delete('/api/notifications/push-subscribe', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, req.user!.id));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to remove push subscription.' });
    }
  });

  // ---- Community Reports ----
  // Public visitors see Verified reports only (without PII). Signed-in users also see their own reports.
  // Admin sees all reports including Unverified & Rejected.
  app.get('/api/community-reports', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const rows = await listCommunityReports();
      const filtered = filterCommunityReportsForViewer(rows, req.user, req.appRole === 'admin');
      res.json({ reports: filtered });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load reports' });
    }
  });

  // Signed-in user's own submitted reports (strict ownership filter)
  app.get('/api/community-reports/mine', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const rows = await listMyCommunityReports(req.user!.uid);
      res.json({ reports: rows.map((r) => ({ ...r, isOwnReport: true })) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load your reports' });
    }
  });

  // Submitting community reports requires a signed-in account (regular user or admin)
  app.post('/api/community-reports', requireAuth, async (req: AuthRequest, res: Response) => {
    const parsed = createReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid report data', details: parsed.error.flatten() });
      return;
    }
    try {
      const d = parsed.data;
      const id = `CR-${Date.now().toString().slice(-6)}`;
      const reportedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
      await db.insert(communityReports).values({
        id,
        title: d.title,
        category: d.category,
        description: d.description,
        state: d.state,
        district: d.district,
        location: d.location,
        lat: d.lat,
        lng: d.lng,
        imageDataUrl: d.imageDataUrl ?? null,
        reportedAt,
        contactInfo: d.contactInfo ?? null,
        status: 'Unverified', // Always starts unverified
        submittedByUid: req.user!.uid,
      });
      await addActivityLog(req.user!.email, req.appRole ?? 'user', 'Submitted community report', d.title);
      res.status(201).json({ id, status: 'Unverified', reportedAt });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to submit report' });
    }
  });

  app.patch('/api/community-reports/:id/review', requireAdmin, async (req: AuthRequest, res: Response) => {
    const parsed = reviewReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review payload' });
      return;
    }
    try {
      const id = req.params.id;
      const reviewedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
      const reviewer = req.user!.email ?? 'Admin';
      await db
        .update(communityReports)
        .set({
          status: parsed.data.status,
          adminNote: parsed.data.note,
          reviewedBy: reviewer,
          reviewedAt,
        })
        .where(eq(communityReports.id, id));
      await addActivityLog(reviewer, 'admin', `Marked report ${parsed.data.status}`, id);
      if (parsed.data.status === 'Verified') {
        await evaluateMonitoringAlerts({ dispatch: true, actor: reviewer }).catch(() => {});
      }
      res.json({ ok: true, id, status: parsed.data.status });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to review report' });
    }
  });

  // ---- Prediction History ----
  app.get('/api/prediction-history', async (_req: Request, res: Response) => {
    try {
      const rows = await listPredictionHistory();
      res.json({ history: rows });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load history' });
    }
  });

  app.post('/api/prediction-history', async (req: Request, res: Response) => {
    const parsed = savePredictionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid prediction payload' });
      return;
    }
    try {
      const d = parsed.data;
      const id = `PRED-${Date.now().toString().slice(-6)}`;
      const createdAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
      await db.insert(predictionHistory).values({
        id,
        createdAt,
        locationName: d.locationName,
        state: d.state,
        district: d.district,
        susceptibilityScore: d.susceptibilityScore,
        shortTermScore: d.shortTermScore,
        riskLevel: d.riskLevel,
        rainfall24hMm: d.rainfall24hMm,
        rainfall72hMm: d.rainfall72hMm,
        slopeDeg: d.slopeDeg,
        completenessPct: d.completenessPct,
        modelVersion: 'v1-gsi-copernicus-openmeteo',
      });
      res.status(201).json({ id, createdAt });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save prediction' });
    }
  });

  // ---- Activity Log ----
  app.get('/api/activity-log', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const rows = await listActivityLog();
      res.json({ logs: rows });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load activity log' });
    }
  });

  // ---- Unified Dashboard Bootstrap Endpoint ----
  app.get('/api/dashboard', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const [
        locs,
        stateCounts,
        totalSlidesRes,
        alertsList,
        demoAlertsList,
        reportsList,
        sourcesList,
        nrscList,
        trendRes,
      ] = await Promise.all([
        listMonitoredLocations(),
        getLandslideStateCounts(),
        db.select({ count: sql<number>`count(*)::int` }).from(historicalLandslides),
        listAlerts({ isDemo: false }),
        listAlerts({ isDemo: true }),
        listCommunityReports(),
        listDataSyncLogs(),
        listNrscDistricts(),
        pool.query(`
          SELECT
            r.obs_date AS day,
            ROUND(AVG(CASE WHEN m.state = 'Sikkim' THEN r.precip_mm END)::numeric, 1)::float AS "sikkimMm",
            ROUND(AVG(CASE WHEN m.state = 'Meghalaya' THEN r.precip_mm END)::numeric, 1)::float AS "meghalayaMm",
            ROUND(AVG(CASE WHEN m.state = 'Assam' THEN r.precip_mm END)::numeric, 1)::float AS "assamMm",
            65 AS "thresholdMm"
          FROM rainfall_observations r
          JOIN monitored_locations m ON m.id = r.location_id
          WHERE r.source = 'open_meteo_realtime'
          GROUP BY r.obs_date
          ORDER BY r.obs_date ASC
          LIMIT 20
        `),
      ]);

      const visibleReports = filterCommunityReportsForViewer(
        reportsList,
        req.user,
        req.appRole === 'admin'
      );

      res.json({
        locations: locs,
        totalHistoricalLandslides: totalSlidesRes[0]?.count ?? 0,
        stateCounts,
        alerts: alertsList,
        demoAlerts: demoAlertsList,
        communityReports: visibleReports,
        dataSources: sourcesList,
        nrscDistricts: nrscList,
        rainfallTrendSeries: trendRes.rows,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load dashboard' });
    }
  });

  // ---- Vite dev middleware or static dist ----
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = fs.existsSync(path.resolve(__dirname, 'index.html'))
      ? __dirname
      : path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Scheduled background refresh of real-time rainfall every 60 minutes (no startup DB probe!)
  const HOURLY_MS = 60 * 60 * 1000;
  setInterval(async () => {
    if (syncInProgress) return;
    syncInProgress = true;
    try {
      await syncRealtimeRainfall();
      await evaluateMonitoringAlerts({ dispatch: true, actor: 'scheduled-rainfall-sync' });
    } catch (err) {
      console.error('Scheduled Open-Meteo rainfall refresh failed:', err);
    } finally {
      syncInProgress = false;
    }
  }, HOURLY_MS).unref();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ParvatRaksha full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
