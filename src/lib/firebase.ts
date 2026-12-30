import { getApp as getExistingFirebaseApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';

export interface ResolvedFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

const REQUIRED_FIREBASE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

function isPlaceholderValue(value: string): boolean {
  return /^YOUR_[A-Z0-9_]+/i.test(value.trim());
}

function readEnv(key: string): string {
  const val = (import.meta.env as Record<string, string | undefined>)[key];
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  return isPlaceholderValue(trimmed) ? '' : trimmed;
}

function sanitizeDatabaseId(raw?: string): string | undefined {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === '(default)' || /^G-[A-Z0-9]+$/i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

function resolveBuildTimeConfig(): {
  config: ResolvedFirebaseConfig;
  missingKeys: string[];
} {
  const config: ResolvedFirebaseConfig = {
    apiKey: readEnv('VITE_FIREBASE_API_KEY'),
    authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: readEnv('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET') || undefined,
    messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') || undefined,
    appId: readEnv('VITE_FIREBASE_APP_ID'),
    firestoreDatabaseId: sanitizeDatabaseId(readEnv('VITE_FIREBASE_DATABASE_ID')),
  };

  const missingKeys = REQUIRED_FIREBASE_ENV_KEYS.filter((key) => !readEnv(key));
  return { config, missingKeys };
}

function initializeFromConfig(config: ResolvedFirebaseConfig): {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
} {
  const firebaseApp =
    getApps().length > 0
      ? getExistingFirebaseApp()
      : initializeApp({
          apiKey: config.apiKey,
          authDomain: config.authDomain,
          projectId: config.projectId,
          storageBucket: config.storageBucket,
          messagingSenderId: config.messagingSenderId,
          appId: config.appId,
        });

  const dbId = sanitizeDatabaseId(config.firestoreDatabaseId);
  const settings = { experimentalAutoDetectLongPolling: true };
  let firestoreDb: Firestore;
  try {
    firestoreDb = dbId
      ? initializeFirestore(firebaseApp, settings, dbId)
      : initializeFirestore(firebaseApp, settings);
  } catch {
    firestoreDb = dbId
      ? getFirestore(firebaseApp, dbId)
      : getFirestore(firebaseApp);
  }

  return {
    app: firebaseApp,
    db: firestoreDb,
    auth: getAuth(firebaseApp),
  };
}

const buildTime = resolveBuildTimeConfig();

let activeConfig: ResolvedFirebaseConfig = buildTime.config;
let missingKeysState: string[] = [...buildTime.missingKeys];
let configuredState: boolean = buildTime.missingKeys.length === 0;
let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;
let initPromise: Promise<boolean> | null = null;

if (configuredState) {
  const initialized = initializeFromConfig(activeConfig);
  appInstance = initialized.app;
  dbInstance = initialized.db;
  authInstance = initialized.auth;
}

export function getFirebaseConfig(): ResolvedFirebaseConfig {
  return activeConfig;
}

export function getFirebaseProjectId(): string {
  return activeConfig.projectId || '';
}

export function getFirebaseDatabaseIdLabel(): string {
  return sanitizeDatabaseId(activeConfig.firestoreDatabaseId) || '(default)';
}

export function getMissingFirebaseEnvKeys(): string[] {
  return [...missingKeysState];
}

export function isFirebaseReady(): boolean {
  return configuredState && Boolean(appInstance && dbInstance && authInstance);
}

export function getApp(): FirebaseApp | null {
  return appInstance;
}

export function getDb(): Firestore | null {
  return dbInstance;
}

export function getFirebaseAuth(): Auth | null {
  return authInstance;
}

export function getFirebaseConfigErrorMessage(): string {
  const missing = getMissingFirebaseEnvKeys();
  if (missing.length === 0) {
    return 'Firebase could not be initialized. Please check your Firebase configuration and reload.';
  }
  return `Firebase is not configured for CivicLens. Missing environment variable${
    missing.length === 1 ? '' : 's'
  }: ${missing.join(', ')}. Add your CivicLens Firebase keys in Settings → Secrets (or Vercel Environment Variables) and reload.`;
}

interface RuntimeConfigPayload {
  configured?: boolean;
  missingKeys?: string[];
  config?: ResolvedFirebaseConfig | null;
}

/**
 * Ensures Firebase is initialized. If VITE_FIREBASE_* keys were not baked in at build time
 * (e.g. injected at runtime via AI Studio Secrets or Vercel runtime env vars), fetches them
 * once from GET /api/firebase-config.
 */
export async function ensureFirebaseInitialized(forceRetry = false): Promise<boolean> {
  if (isFirebaseReady()) {
    return true;
  }

  if (initPromise && !forceRetry) {
    return initPromise;
  }

  const run = async (): Promise<boolean> => {
    try {
      const response = await fetch('/api/firebase-config', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        return false;
      }

      const payload = (await response.json().catch(() => null)) as RuntimeConfigPayload | null;
      if (!payload || !payload.configured || !payload.config) {
        if (Array.isArray(payload?.missingKeys) && payload.missingKeys.length > 0) {
          missingKeysState = payload.missingKeys;
        }
        return false;
      }

      const cfg = payload.config;
      if (
        !cfg.apiKey ||
        !cfg.authDomain ||
        !cfg.projectId ||
        !cfg.appId ||
        isPlaceholderValue(cfg.apiKey) ||
        isPlaceholderValue(cfg.authDomain) ||
        isPlaceholderValue(cfg.projectId) ||
        isPlaceholderValue(cfg.appId)
      ) {
        return false;
      }

      activeConfig = cfg;
      missingKeysState = [];
      const initialized = initializeFromConfig(cfg);
      appInstance = initialized.app;
      dbInstance = initialized.db;
      authInstance = initialized.auth;
      configuredState = true;
      return true;
    } catch {
      return false;
    } finally {
      if (!configuredState) {
        initPromise = null;
      }
    }
  };

  initPromise = run();
  return initPromise;
}

// Keep convenient read-only snapshots for legacy imports
export const firebaseConfig = activeConfig;
export const missingFirebaseEnvKeys = missingKeysState;
export const isFirebaseConfigured = configuredState;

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
  errorCode: string | null;
  operationType: OperationType;
  path: string | null;
  batchPaths?: string[];
  projectId: string | null;
  databaseId: string;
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

export function extractFirebaseErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.length > 0) return code;
  }
  return null;
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  batchPaths?: string[],
): FirestoreErrorInfo {
  const user = authInstance?.currentUser ?? null;
  return {
    error: error instanceof Error ? error.message : String(error),
    errorCode: extractFirebaseErrorCode(error),
    operationType,
    path,
    ...(batchPaths && batchPaths.length > 0 ? { batchPaths } : {}),
    projectId: activeConfig.projectId || null,
    databaseId: getFirebaseDatabaseIdLabel(),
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

export async function testFirestoreConnection(force = false): Promise<{ offline: boolean }> {
  const db = getDb();
  if (!isFirebaseReady() || !db) {
    return { offline: false };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { offline: true };
  }
  if (connectionTested && !force) return { offline: false };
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
