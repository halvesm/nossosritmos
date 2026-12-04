import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/userinfo.profile');
provider.addScope('https://www.googleapis.com/auth/userinfo.email');
provider.setCustomParameters({ prompt: 'select_account' });

let cachedAccessToken: string | null = null;

export interface GoogleSignInResult {
  idToken: string;
  accessToken: string | null;
  name: string;
  email: string;
  photoUrl: string;
}

export async function signInWithGoogleAccount(): Promise<GoogleSignInResult> {
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedAccessToken = credential?.accessToken ?? null;
  const idToken = await result.user.getIdToken();

  return {
    idToken,
    accessToken: cachedAccessToken,
    name: result.user.displayName || '',
    email: result.user.email || '',
    photoUrl: result.user.photoURL || '',
  };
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
