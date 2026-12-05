import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import type { AuthUserProfile } from '../types/ultron';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId,
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function getFirebaseDb(): Firestore | null {
  return db;
}

export function getFirebaseAuth(): Auth | null {
  return auth;
}

export async function getFirebaseIdToken(): Promise<string | null> {
  const user = auth?.currentUser;
  return user ? user.getIdToken() : null;
}

export function mapFirebaseUser(user: User): AuthUserProfile {
  return {
    uid: user.uid,
    displayName: user.displayName || user.email?.split('@')[0] || 'Commander',
    email: user.email || '',
    photoURL: user.photoURL || null,
  };
}

export function subscribeToAuthChanges(
  onUser: (user: AuthUserProfile | null) => void,
  onError: (message: string) => void,
): () => void {
  if (!auth) {
    onUser(null);
    return () => {};
  }

  // Resolve any pending redirect sign-in result cleanly
  void getRedirectResult(auth).catch((err) => {
    const code = (err as { code?: string })?.code;
    if (code && code !== 'auth/no-auth-event') {
      onError(formatFirebaseAuthError(err));
    }
  });

  return onAuthStateChanged(
    auth,
    (fbUser) => {
      onUser(fbUser ? mapFirebaseUser(fbUser) : null);
    },
    (err) => {
      onError(formatFirebaseAuthError(err));
    },
  );
}

export async function signInWithGoogle(): Promise<{ redirected: boolean }> {
  if (!auth) {
    throw new Error(
      'Firebase is not configured yet. Add your VITE_FIREBASE_* variables to .env and restart the dev server.',
    );
  }

  try {
    await signInWithPopup(auth, googleProvider);
    return { redirected: false };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return { redirected: true };
    }
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await firebaseSignOut(auth);
}

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in was cancelled before completing. Click "Continue with Google" whenever you are ready.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in window is already open. Please complete or close it first.';
    case 'auth/popup-blocked':
      return 'Popup sign-in was blocked by your browser. Redirecting to Google Sign-In...';
    case 'auth/network-request-failed':
      return 'Network connection error while contacting Google Sign-In. Please check your internet connection.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in your Firebase Console Authentication settings. Add localhost or your host under Authorized Domains.';
    case 'auth/invalid-api-key':
      return 'The configured Firebase API key appears invalid. Verify VITE_FIREBASE_API_KEY in your .env file.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'Unable to sign in with Google right now. Please try again.';
  }
}
