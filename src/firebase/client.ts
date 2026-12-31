import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  CALENDAR_SCOPE,
  createBaseGoogleSignInProvider,
  createCalendarSyncProvider,
} from './googleAuthProviders.ts';

const typedConfig = firebaseConfig as typeof firebaseConfig & {
  firestoreDatabaseId?: string;
};

const app = initializeApp(typedConfig);

// CRITICAL: Pass firestoreDatabaseId from firebase-applet-config.json
export const db = getFirestore(app, typedConfig.firestoreDatabaseId || '(default)');
export const auth = getAuth(app);

export { CALENDAR_SCOPE };

const googleProvider = createBaseGoogleSignInProvider();

// In-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedCalendarAccessToken: string | null = null;
let isSigningIn = false;

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationTypeValue = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationTypeValue;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationTypeValue,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export function subscribeAuthState(
  onUserChange: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user && !isSigningIn) {
      cachedCalendarAccessToken = null;
    }
    onUserChange(user);
  });
}

export async function signInWithGoogle(): Promise<User> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedCalendarAccessToken = credential.accessToken;
    }
    return result.user;
  } catch (err: any) {
    if (err?.code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      throw new Error(
        `This domain (${host}) is not authorized in Firebase. Add ${host} to Firebase Console > Authentication > Settings > Authorized domains.`
      );
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function requestCalendarAccessToken(): Promise<string> {
  if (cachedCalendarAccessToken) {
    return cachedCalendarAccessToken;
  }
  const currentUser = auth.currentUser;
  const calendarProvider = createCalendarSyncProvider(currentUser?.email);
  const result = currentUser
    ? await reauthenticateWithPopup(currentUser, calendarProvider)
    : await signInWithPopup(auth, calendarProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Google Calendar permission token.');
  }
  cachedCalendarAccessToken = credential.accessToken;
  return cachedCalendarAccessToken;
}

export function clearCalendarAccessToken(): void {
  cachedCalendarAccessToken = null;
}

export function hasCalendarAccessToken(): boolean {
  return Boolean(cachedCalendarAccessToken);
}

export async function signOutUser(): Promise<void> {
  cachedCalendarAccessToken = null;
  await signOut(auth);
}

export async function getFirebaseIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User is not signed in.');
  }
  return user.getIdToken();
}
