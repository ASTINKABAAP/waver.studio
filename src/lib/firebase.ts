import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// Held exclusively in JS memory (never localStorage or sessionStorage)
let inMemoryAdminToken: string | null = null;
let inMemoryAdminEmail: string | null = null;

export function setInMemoryAdminSession(token: string | null, email: string | null): void {
  inMemoryAdminToken = token;
  inMemoryAdminEmail = email;
}

export function getInMemoryAdminSession(): { token: string | null; email: string | null } {
  return { token: inMemoryAdminToken, email: inMemoryAdminEmail };
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

export const logOut = async () => {
  inMemoryAdminToken = null;
  inMemoryAdminEmail = null;
  try {
    await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' });
  } catch {
    // ignore logout network error
  }
  await signOut(auth);
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  let token = inMemoryAdminToken;

  if (!token) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (user) {
      token = await user.getIdToken();
    }
  }

  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(input, { ...init, headers, credentials: 'include' });
  if (response.status === 401 && inMemoryAdminToken) {
    inMemoryAdminToken = null;
    inMemoryAdminEmail = null;
  }
  return response;
}
