import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// In-memory opaque session token (never stored in localStorage or sessionStorage)
let appSessionToken: string | null = null;

export function setAppSessionToken(token: string | null): void {
  appSessionToken = token;
}

export function getAppSessionToken(): string | null {
  return appSessionToken;
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

export const logOut = async () => {
  appSessionToken = null;
  if (auth.currentUser) {
    await signOut(auth);
  }
};

export async function getAuthHeaders(extra: Record<string, string> = {}): Promise<Headers> {
  const headers = new Headers(extra);
  if (appSessionToken) {
    headers.set('Authorization', `Bearer ${appSessionToken}`);
    return headers;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }
  return headers;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  let token: string | null = appSessionToken;
  if (!token) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (user) {
      token = await user.getIdToken();
    }
  }
  if (!token) {
    throw new Error('Please sign in to perform this action.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
