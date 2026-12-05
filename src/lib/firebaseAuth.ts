import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type UserCredential,
} from 'firebase/auth';
import defaultConfig from '../../firebase-applet-config.json';

const firebaseConfig = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || defaultConfig.projectId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || defaultConfig.appId,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || defaultConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || defaultConfig.authDomain,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || defaultConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || defaultConfig.messagingSenderId,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('profile');
provider.addScope('email');
provider.setCustomParameters({ prompt: 'select_account' });

let cachedAccessToken: string | null = null;

export interface GoogleSignInResult {
  idToken: string;
  accessToken: string | null;
  name: string;
  email: string;
  photoUrl: string;
}

async function credentialToResult(result: UserCredential): Promise<GoogleSignInResult> {
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedAccessToken = credential?.accessToken ?? null;
  const idToken = await result.user.getIdToken(true);

  return {
    idToken,
    accessToken: cachedAccessToken,
    name: result.user.displayName || '',
    email: result.user.email || '',
    photoUrl: result.user.photoURL || '',
  };
}

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : '';
  const combined = `${code} ${msg}`;

  if (combined.includes('popup-closed-by-user')) {
    return 'Login Google cancelado.';
  }
  if (combined.includes('cancelled-popup-request')) {
    return 'Outra janela de login Google já está aberta.';
  }
  if (combined.includes('popup-blocked')) {
    return 'Pop-up bloqueado pelo navegador. Permita pop-ups para continuar.';
  }
  if (combined.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    return `Domínio "${host}" não autorizado no Firebase (${firebaseConfig.projectId}). Acesse por http://localhost:3000 ou autorize "${host}" em Firebase Console > Authentication > Settings > Authorized domains.`;
  }
  if (combined.includes('operation-not-allowed')) {
    return 'O provedor Google não está ativado no Firebase Authentication.';
  }
  if (combined.includes('network-request-failed')) {
    return 'Falha de conexão com o Google. Verifique sua internet e tente novamente.';
  }
  return msg || 'Não foi possível entrar pelo Google agora.';
}

export async function consumeGoogleRedirectResult(): Promise<GoogleSignInResult | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result) return null;
    return await credentialToResult(result);
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signInWithGoogleAccount(): Promise<GoogleSignInResult | 'redirecting'> {
  try {
    const result = await signInWithPopup(auth, provider);
    return await credentialToResult(result);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return 'redirecting';
    }
    throw new Error(formatFirebaseAuthError(err));
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleAccount(): Promise<void> {
  cachedAccessToken = null;
  try {
    await signOut(auth);
  } catch {
    // Ignore if no active Firebase session
  }
}
