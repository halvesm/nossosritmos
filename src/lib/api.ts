import {
  clearDemoSession,
  dispatchApiRequest,
  isDemoSession,
  signOutFirebaseSession,
  waitForAuthReady,
} from './firebaseBackend.ts';
import { auth } from './firebaseAuth.ts';

const TOKEN_KEY = 'nossos_ritmos_token';

export function getStoredToken(): string | null {
  if (isDemoSession()) return 'demo';
  if (auth.currentUser) return auth.currentUser.uid;
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      clearDemoSession();
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export async function restoreSessionReady(): Promise<boolean> {
  if (isDemoSession()) return true;
  const fbUser = await waitForAuthReady();
  return Boolean(fbUser);
}

export async function clearAllSessions(): Promise<void> {
  setStoredToken(null);
  await signOutFirebaseSession();
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  return dispatchApiRequest<T>(path, options);
}
