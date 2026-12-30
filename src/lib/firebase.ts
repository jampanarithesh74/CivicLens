import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import bundledConfig from '../../firebase-applet-config.json';

interface ResolvedFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

function readEnv(key: string): string {
  const val = (import.meta.env as Record<string, string | undefined>)[key];
  return typeof val === 'string' ? val.trim() : '';
}

function resolveFirebaseConfig(): ResolvedFirebaseConfig {
  const envApiKey = readEnv('VITE_FIREBASE_API_KEY');
  const envAuthDomain = readEnv('VITE_FIREBASE_AUTH_DOMAIN');
  const envProjectId = readEnv('VITE_FIREBASE_PROJECT_ID');
  const envAppId = readEnv('VITE_FIREBASE_APP_ID');
  const envDatabaseId = readEnv('VITE_FIREBASE_DATABASE_ID');

  // Prefer VITE_FIREBASE_* environment variables (used on Vercel and external deployments),
  // falling back to the provisioned firebase-applet-config.json in AI Studio.
  if (envApiKey && envAuthDomain && envProjectId && envAppId) {
    return {
      apiKey: envApiKey,
      authDomain: envAuthDomain,
      projectId: envProjectId,
      storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET') || undefined,
      messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') || undefined,
      appId: envAppId,
      firestoreDatabaseId: envDatabaseId || undefined,
    };
  }

  return {
    apiKey: bundledConfig.apiKey,
    authDomain: bundledConfig.authDomain,
    projectId: bundledConfig.projectId,
    storageBucket: bundledConfig.storageBucket || undefined,
    messagingSenderId: bundledConfig.messagingSenderId || undefined,
    appId: bundledConfig.appId,
    firestoreDatabaseId: bundledConfig.firestoreDatabaseId || undefined,
  };
}

export const firebaseConfig = resolveFirebaseConfig();

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId,
);

const app: FirebaseApp = initializeApp(firebaseConfig);

// Pass named database ID explicitly when configured; auto-detect long polling for iframe/proxy resilience.
function createFirestoreInstance(): Firestore {
  const settings = { experimentalAutoDetectLongPolling: true };
  try {
    return firebaseConfig.firestoreDatabaseId
      ? initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId)
      : initializeFirestore(app, settings);
  } catch {
    return firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  }
}

export const db: Firestore = createFirestoreInstance();

export const auth: Auth = getAuth(app);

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
    providerInfo: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const user = auth.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId ?? null,
          email: provider.email ?? null,
        })) ?? [],
    },
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const info = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error:', JSON.stringify(info));
  throw new Error(JSON.stringify(info));
}

export function isOfflineError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  return (
    lower.includes('client is offline') ||
    lower.includes('unavailable') ||
    lower.includes('network') ||
    lower.includes('failed to fetch')
  );
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<{ offline: boolean }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { offline: true };
  }
  if (connectionTested) return { offline: false };
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { offline: false };
  } catch (error) {
    if (isOfflineError(error)) {
      connectionTested = false;
      console.warn(
        'CivicLens: Unable to reach Cloud Firestore right now. Check your network connection or firewall/ad-blocker rules, then click Retry.',
      );
      return { offline: true };
    }
    return { offline: false };
  }
}
