import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  reload,
  sendEmailVerification,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const OWNER_EMAIL = 'zencrimson18@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isOwnerUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return user.email.toLowerCase() === OWNER_EMAIL;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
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
  operationType: OperationType,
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export const NATIVE_DEEP_LINK_SCHEME = 'com.jstreaders.app';
export const NATIVE_GOOGLE_BRIDGE_URL =
  'https://jst-readers.vercel.app/?native_google_auth=1';

export async function signInWithGooglePopupForBridge() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithGoogle() {
  if (Capacitor.isNativePlatform()) {
    await Browser.open({
      url: NATIVE_GOOGLE_BRIDGE_URL,
      presentationStyle: 'fullscreen',
    });
    return null;
  }
  return signInWithPopup(auth, googleProvider);
}

export async function completeNativeGoogleAuthFromUrl(rawUrl: string): Promise<boolean> {
  if (!rawUrl || !rawUrl.startsWith(`${NATIVE_DEEP_LINK_SCHEME}://auth`)) {
    return false;
  }

  let paramSource = '';
  const hashIdx = rawUrl.indexOf('#');
  const queryIdx = rawUrl.indexOf('?');
  if (hashIdx >= 0) {
    paramSource = rawUrl.slice(hashIdx + 1);
  } else if (queryIdx >= 0) {
    paramSource = rawUrl.slice(queryIdx + 1);
  }

  const params = new URLSearchParams(paramSource);
  const err = params.get('error');
  if (err) {
    await Browser.close().catch(() => {});
    throw new Error(err);
  }

  const idToken = params.get('idToken') || '';
  const accessToken = params.get('accessToken') || '';
  if (!idToken && !accessToken) {
    return false;
  }

  await Browser.close().catch(() => {});
  const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
  await signInWithCredential(auth, credential);
  return true;
}

export function initNativeAuthDeepLinkListener(
  onError?: (message: string) => void
): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let active = true;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  const handleUrl = async (url?: string | null) => {
    if (!active || !url) return;
    try {
      await completeNativeGoogleAuthFromUrl(url);
    } catch (err: any) {
      onError?.(err?.message || 'Gagal menyelesaikan login Google di APK.');
    }
  };

  void CapacitorApp.getLaunchUrl()
    .then((launch) => handleUrl(launch?.url))
    .catch(() => {});

  void CapacitorApp.addListener('appUrlOpen', ({ url }) => {
    void handleUrl(url);
  })
    .then((handle) => {
      if (active) {
        listenerHandle = handle;
      } else {
        void handle.remove().catch(() => {});
      }
    })
    .catch(() => {});

  return () => {
    active = false;
    void listenerHandle?.remove().catch(() => {});
  };
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(
  displayName: string,
  email: string,
  password: string
) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 60) });
  }
  await sendEmailVerification(cred.user);
  return cred;
}

export async function resendVerificationEmail() {
  if (!auth.currentUser) throw new Error('Tidak ada sesi pengguna aktif.');
  return sendEmailVerification(auth.currentUser);
}

export async function refreshAuthUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  return auth.currentUser;
}

export async function signOutUser() {
  return signOut(auth);
}

/**
 * Converts arbitrary ID into a Firestore-safe document ID matching ^[a-zA-Z0-9_\-]+$ with max 128 chars.
 */
export function safeDocId(rawId: string): string {
  const cleaned = rawId
    .replace(/:/g, '__')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 120);
  return cleaned || 'item';
}
