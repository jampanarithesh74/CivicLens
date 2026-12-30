import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  Issue,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
  NewIssueInput,
  TimelineEvent,
  UserProfile,
  UserRole,
} from '../types/civic';
import { CATEGORY_IMAGES } from '../data/catalog';
import {
  CategoryDepartmentMap,
  DEFAULT_DEPARTMENT_MAPPING,
  DEFAULT_MUNICIPAL_CORPORATION,
  DepartmentRule,
  MUNICIPAL_CORPORATIONS,
  MunicipalCorporation,
  resolveDepartment,
} from '../config/departments';
import {
  buildFirestoreErrorInfo,
  ensureFirebaseInitialized,
  getDb,
  getFirebaseAuth,
  getFirebaseConfigErrorMessage,
  getFirebaseDatabaseIdLabel,
  getFirebaseProjectId,
  isFirebaseReady,
  isOfflineError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import { formatAuthError, isAuthSetupError } from '../utils/authErrors';
import {
  compressDataUrlForFirestore,
  formatCoordinates,
  formatReadableDate,
  formatReadableTimestamp,
  getDistanceMeters,
} from '../utils/geo';

// Local UI preferences only (no roles, user PII, or issues stored in localStorage).
const DEPT_MAP_STORAGE_KEY = 'civiclens_dept_map_v1';
const CORP_STORAGE_KEY = 'civiclens_municipality_v1';
const LEGACY_ROLE_STORAGE_KEY = 'civiclens_active_role_clean_v3';
const LEGACY_NAME_STORAGE_KEY = 'civiclens_user_name_clean_v3';

const MAX_PHOTO_DOC_BYTES = 750_000;

export interface DuplicateMatch {
  issue: Issue;
  distanceMeters: number;
}

interface StatusUpdateOptions {
  afterImageUrl?: string;
  note?: string;
  actor?: string;
}

interface RegisterInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
}

interface AuthActionResult {
  ok: boolean;
  isAdmin?: boolean;
  linkedGuest?: boolean;
  error?: string;
}

interface RawFirestoreIssue {
  id: string;
  title: string;
  description: string;
  category: IssueCategory;
  department: string;
  status: IssueStatus;
  severity: IssueSeverity;
  severityReason?: string;
  aiAnalyzed?: boolean;
  captureSource: 'camera' | 'gallery';
  capturedAt: string;
  gpsAccuracyMeters?: number;
  locationVerified: boolean;
  location: string;
  district: string;
  lat: number;
  lng: number;
  coordinates: string;
  reportedBy: string;
  reportedByUid: string;
  reportedDate: string;
  updatedDate: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  upvotes: number;
  hasBeforePhoto: boolean;
  hasAfterPhoto: boolean;
  beforePhotoUrl?: string;
  resolutionNote?: string;
  reopenedCount: number;
  timeline: TimelineEvent[];
}

interface IssuesContextValue {
  issues: Issue[];
  authReady: boolean;
  adminCheckDone: boolean;
  isAdmin: boolean;
  isGuest: boolean;
  userEmail: string | null;
  userProfile: UserProfile | null;
  activeRole: UserRole;
  userName: string;
  userId: string | null;
  isLoading: boolean;
  isOffline: boolean;
  syncError: string | null;
  needsAnonymousAuthSetup: boolean;
  departmentMapping: CategoryDepartmentMap;
  municipalCorporation: MunicipalCorporation;
  continueAsGuest: () => Promise<AuthActionResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  registerWithEmail: (input: RegisterInput) => Promise<AuthActionResult>;
  signOutUser: () => Promise<void>;
  setMunicipalCorporation: (corp: MunicipalCorporation) => void;
  updateDepartmentRule: (category: IssueCategory, rule: DepartmentRule) => void;
  resetDepartmentMapping: () => void;
  storageError: string | null;
  clearStorageError: () => void;
  retrySync: () => void;
  getIssuePhoto: (issueId: string, kind: 'before' | 'after') => Promise<string | null>;
  getIssueById: (id: string) => Issue | undefined;
  addIssue: (input: NewIssueInput) => Promise<Issue>;
  toggleUpvote: (id: string) => Promise<void>;
  updateIssueStatus: (
    id: string,
    nextStatus: IssueStatus,
    options?: StatusUpdateOptions,
  ) => Promise<{ ok: boolean; error?: string }>;
  updateIssueDepartment: (
    id: string,
    nextDepartment: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  reopenIssue: (id: string, reason?: string) => Promise<{ ok: boolean; error?: string }>;
  findNearbyDuplicate: (
    category: IssueCategory,
    lat: number,
    lng: number,
    maxDistanceMeters?: number,
  ) => DuplicateMatch | null;
  clearAllIssues: () => Promise<void>;
}

const IssuesContext = createContext<IssuesContextValue | undefined>(undefined);

function loadInitialDeptMap(): CategoryDepartmentMap {
  try {
    const raw = window.localStorage.getItem(DEPT_MAP_STORAGE_KEY);
    if (!raw) return DEFAULT_DEPARTMENT_MAPPING;
    const parsed = JSON.parse(raw) as Partial<CategoryDepartmentMap>;
    return { ...DEFAULT_DEPARTMENT_MAPPING, ...parsed };
  } catch {
    return DEFAULT_DEPARTMENT_MAPPING;
  }
}

function loadInitialCorporation(): MunicipalCorporation {
  try {
    const raw = window.localStorage.getItem(CORP_STORAGE_KEY) as MunicipalCorporation | null;
    if (raw && MUNICIPAL_CORPORATIONS.includes(raw)) return raw;
    return DEFAULT_MUNICIPAL_CORPORATION;
  } catch {
    return DEFAULT_MUNICIPAL_CORPORATION;
  }
}

function clearLegacyLocalAuthKeys(): void {
  try {
    window.localStorage.removeItem(LEGACY_ROLE_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_NAME_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

function formatUserFriendlyFirebaseError(
  error: unknown,
  fallback: string,
  context?: { operation?: string; path?: string },
): string {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  const projectId = getFirebaseProjectId();
  const databaseId = getFirebaseDatabaseIdLabel();
  if (isAuthSetupError(error)) {
    return formatAuthError(error, 'guest', projectId);
  }
  if (lower.includes('quota exceeded')) {
    return 'Firestore daily quota has been exceeded. It resets daily at midnight Pacific.';
  }
  if (lower.includes('auth/network-request-failed')) {
    return formatAuthError(error, 'login', projectId);
  }
  if (isOfflineError(error)) {
    return 'Unable to reach Cloud Firestore. Check your internet connection and tap Retry.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    const target = projectId ? `${projectId} / ${databaseId}` : databaseId;
    const where =
      context?.operation && context?.path
        ? ` (${context.operation} ${context.path} on ${target})`
        : ` (${target})`;
    return `Permission denied by Firestore security rules${where}. Confirm the latest firestore.rules are published to that exact project and database, and that your account has access to this action.`;
  }
  return fallback;
}

function detectMimeType(dataUrl: string): 'image/jpeg' | 'image/webp' | 'image/png' | null {
  if (dataUrl.startsWith('data:image/jpeg;base64,')) return 'image/jpeg';
  if (dataUrl.startsWith('data:image/webp;base64,')) return 'image/webp';
  if (dataUrl.startsWith('data:image/png;base64,')) return 'image/png';
  return null;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean as T;
}

async function checkAdminDoc(uid: string): Promise<boolean> {
  const firestoreDb = getDb();
  if (!firestoreDb) return false;
  try {
    const snap = await getDoc(doc(firestoreDb, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const firestoreDb = getDb();
  if (!firestoreDb) return null;
  try {
    const snap = await getDoc(doc(firestoreDb, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<UserProfile>;
    if (!data.fullName || !data.email) return null;
    return {
      uid,
      fullName: data.fullName,
      phone: data.phone || '',
      email: data.email,
    };
  } catch {
    return null;
  }
}

export const IssuesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [rawIssues, setRawIssues] = useState<RawFirestoreIssue[]>([]);
  const [upvotedIds, setUpvotedIds] = useState<Set<string>>(new Set());
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminCheckDone, setAdminCheckDone] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [issuesLoaded, setIssuesLoaded] = useState(false);
  const [syncAttempt, setSyncAttempt] = useState(0);

  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [needsAnonymousAuthSetup, setNeedsAnonymousAuthSetup] = useState(false);

  const [departmentMapping, setDepartmentMapping] = useState<CategoryDepartmentMap>(loadInitialDeptMap);
  const [municipalCorporation, setMunicipalCorporationState] =
    useState<MunicipalCorporation>(loadInitialCorporation);

  const photoCacheRef = useRef<Map<string, string>>(new Map());
  const inflightPhotosRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const pendingUpvotesRef = useRef<Set<string>>(new Set());
  const authSeqRef = useRef(0);
  const currentUidRef = useRef<string | null>(null);
  const syncErrorSourceRef = useRef<'config' | 'list' | 'action' | null>(null);

  // Clean up any legacy client-side role/name keys from earlier prototypes
  useEffect(() => {
    clearLegacyLocalAuthKeys();
  }, []);

  // Track browser online/offline transitions
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setSyncAttempt((prev) => prev + 1);
    };
    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Persist local UI preferences (not issues, roles, or user PII)
  useEffect(() => {
    try {
      window.localStorage.setItem(DEPT_MAP_STORAGE_KEY, JSON.stringify(departmentMapping));
    } catch {
      // Ignore preference storage errors
    }
  }, [departmentMapping]);

  // Observe Firebase Auth state without auto-signing in on logout.
  // Supports both build-time VITE_FIREBASE_* and runtime /api/firebase-config secrets.
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const bootstrap = async () => {
      const ready = await ensureFirebaseInitialized(syncAttempt > 0);
      if (!active) return;

      const firebaseAuth = getFirebaseAuth();
      if (!ready || !firebaseAuth) {
        authSeqRef.current += 1;
        currentUidRef.current = null;
        photoCacheRef.current.clear();
        setUser(null);
        setUserProfile(null);
        setIsAdmin(false);
        setAdminCheckDone(true);
        setAuthReady(true);
        setRawIssues([]);
        setUpvotedIds(new Set());
        setIssuesLoaded(true);
        syncErrorSourceRef.current = 'config';
        setSyncError(getFirebaseConfigErrorMessage());
        return;
      }

      if (syncErrorSourceRef.current === 'config') {
        syncErrorSourceRef.current = null;
        setSyncError(null);
      }

      unsubscribe = onAuthStateChanged(firebaseAuth, async (currentUser) => {
        if (!active) return;
        const seq = ++authSeqRef.current;

        if (!currentUser) {
          currentUidRef.current = null;
          photoCacheRef.current.clear();
          setUser(null);
          setUserProfile(null);
          setIsAdmin(false);
          setAdminCheckDone(true);
          setAuthReady(true);
          setRawIssues([]);
          setUpvotedIds(new Set());
          setIssuesLoaded(true);
          return;
        }

        const switchedAccount = currentUidRef.current !== currentUser.uid;
        currentUidRef.current = currentUser.uid;

        // Immediately clear any prior admin state, profile, and account-scoped data
        // before verifying the new user's /admins/{uid} document.
        setIsAdmin(false);
        setUserProfile(null);
        setAdminCheckDone(false);
        if (switchedAccount) {
          photoCacheRef.current.clear();
          setRawIssues([]);
          setUpvotedIds(new Set());
          setIssuesLoaded(false);
        }
        setUser(currentUser);
        setNeedsAnonymousAuthSetup(false);
        setAuthReady(true);

        // Ensure the Auth ID token is minted before triggering any Firestore reads/writes.
        try {
          await currentUser.getIdToken();
        } catch (err) {
          if (isOfflineError(err)) {
            setIsOffline(true);
          }
        }
        if (!active || seq !== authSeqRef.current) return;

        const [conn, adminFlag, profile] = await Promise.all([
          testFirestoreConnection(syncAttempt > 0),
          checkAdminDoc(currentUser.uid),
          currentUser.isAnonymous ? Promise.resolve(null) : fetchUserProfile(currentUser.uid),
        ]);

        if (!active || seq !== authSeqRef.current || firebaseAuth.currentUser?.uid !== currentUser.uid) {
          return;
        }
        setIsOffline(conn.offline);
        setIsAdmin(adminFlag);
        setUserProfile(profile);
        setAdminCheckDone(true);
      });
    };

    void bootstrap();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [syncAttempt]);

  const uid = user?.uid ?? null;
  const effectiveIsAdmin = Boolean(uid && adminCheckDone && isAdmin);
  const isGuest = Boolean(user?.isAnonymous);
  const userEmail = user?.email ?? userProfile?.email ?? null;
  const activeRole: UserRole = effectiveIsAdmin ? UserRole.ADMIN : UserRole.CITIZEN;
  const userName = effectiveIsAdmin
    ? userProfile?.fullName || userEmail?.split('@')[0] || 'Administrator'
    : userProfile?.fullName || (isGuest ? 'Guest Citizen' : userEmail?.split('@')[0] || '');

  // Real-time Firestore listener for all public civic issues (metadata only)
  useEffect(() => {
    const firestoreDb = getDb();
    if (!authReady || !uid || !firestoreDb) {
      return;
    }

    const issuesQuery = query(
      collection(firestoreDb, 'issues'),
      where('status', 'in', [
        IssueStatus.PENDING,
        IssueStatus.IN_PROGRESS,
        IssueStatus.RESOLVED,
      ]),
      limit(150),
    );

    const unsubscribe = onSnapshot(
      issuesQuery,
      (snapshot) => {
        const list: RawFirestoreIssue[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as RawFirestoreIssue;
          list.push({
            ...data,
            id: data.id || docSnap.id,
            department:
              data.department ||
              resolveDepartment(data.category, DEFAULT_MUNICIPAL_CORPORATION),
            timeline: Array.isArray(data.timeline) ? data.timeline : [],
          });
        });

        list.sort((a, b) => {
          // Newly written docs awaiting serverTimestamp() have createdAt === null; keep them at the top.
          const aMs = a.createdAt ? (a.createdAt.toMillis?.() ?? 0) : Number.MAX_SAFE_INTEGER;
          const bMs = b.createdAt ? (b.createdAt.toMillis?.() ?? 0) : Number.MAX_SAFE_INTEGER;
          return bMs - aMs;
        });

        setRawIssues(list);
        setIssuesLoaded(true);
        if (!snapshot.metadata.fromCache) {
          setIsOffline(false);
        }
        // Preserve write/action errors so background snapshot ticks never hide them.
        if (syncErrorSourceRef.current === 'list' || syncErrorSourceRef.current === 'config') {
          syncErrorSourceRef.current = null;
          setSyncError(null);
        }
      },
      (error) => {
        const info = buildFirestoreErrorInfo(error, OperationType.LIST, 'issues');
        console.error('Firestore Error:', JSON.stringify(info));
        setIssuesLoaded(true);
        if (isOfflineError(error)) {
          setIsOffline(true);
        }
        syncErrorSourceRef.current = 'list';
        setSyncError(
          formatUserFriendlyFirebaseError(
            error,
            'Could not load civic issues from Cloud Firestore. Tap Retry to try again.',
            { operation: OperationType.LIST, path: 'issues' },
          ),
        );
      },
    );

    return unsubscribe;
  }, [authReady, uid, syncAttempt]);

  // Real-time single listener for the current user's upvoted issue IDs
  useEffect(() => {
    const firestoreDb = getDb();
    if (!authReady || !uid || !firestoreDb) {
      setUpvotedIds(new Set());
      return;
    }

    const upvotesQuery = query(
      collection(firestoreDb, 'users', uid, 'upvotes'),
      where('userId', '==', uid),
      limit(200),
    );

    const unsubscribe = onSnapshot(
      upvotesQuery,
      (snapshot) => {
        const next = new Set<string>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as { issueId?: string };
          next.add(data.issueId || docSnap.id);
        });
        setUpvotedIds(next);
      },
      (error) => {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.LIST,
          `users/${uid}/upvotes`,
        );
        console.error('Firestore Error:', JSON.stringify(info));
      },
    );

    return unsubscribe;
  }, [authReady, uid, syncAttempt]);

  // Combine Firestore issue metadata + user-specific flags + cached photo URLs
  const issues = useMemo<Issue[]>(() => {
    return rawIssues.map((item) => {
      const beforeCacheKey = `${item.id}:before`;
      const afterCacheKey = `${item.id}:after`;
      const cachedBefore = photoCacheRef.current.get(beforeCacheKey);
      const cachedAfter = photoCacheRef.current.get(afterCacheKey);

      return {
        id: item.id,
        title: item.title,
        description: item.description,
        category: item.category,
        department: item.department,
        status: item.status,
        severity: item.severity,
        severityReason: item.severityReason,
        aiAnalyzed: item.aiAnalyzed,
        captureSource: item.captureSource,
        capturedAt: item.capturedAt,
        gpsAccuracyMeters: item.gpsAccuracyMeters,
        locationVerified: item.locationVerified,
        location: item.location,
        district: item.district,
        lat: item.lat,
        lng: item.lng,
        coordinates: item.coordinates,
        reportedBy: item.reportedBy,
        reportedByUid: item.reportedByUid,
        reportedDate: item.reportedDate,
        updatedDate: item.updatedDate,
        createdAtMs: item.createdAt?.toMillis?.() ?? undefined,
        upvotes: item.upvotes,
        upvotedByMe: upvotedIds.has(item.id),
        imageUrl: cachedBefore || item.beforePhotoUrl || '',
        afterImageUrl: cachedAfter || undefined,
        hasBeforePhoto: item.hasBeforePhoto,
        hasAfterPhoto: item.hasAfterPhoto,
        resolutionNote: item.resolutionNote,
        isMine: Boolean(uid && item.reportedByUid === uid),
        reopenedCount: item.reopenedCount,
        timeline: item.timeline,
      };
    });
  }, [rawIssues, upvotedIds, uid]);

  // Lazy-fetch a separate compressed photo document from /issues/{issueId}/photos/{kind}
  const getIssuePhoto = useCallback(
    async (issueId: string, kind: 'before' | 'after'): Promise<string | null> => {
      const cacheKey = `${issueId}:${kind}`;
      const cached = photoCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const existingPromise = inflightPhotosRef.current.get(cacheKey);
      if (existingPromise) return existingPromise;

      const currentAuth = getFirebaseAuth();
      const currentDb = getDb();
      const currentUid = currentAuth?.currentUser?.uid;
      if (!currentUid || !currentDb) return null;

      const fetchPromise = (async () => {
        const photoPath = `issues/${issueId}/photos/${kind}`;
        try {
          const snap = await getDoc(doc(currentDb, 'issues', issueId, 'photos', kind));
          if (!snap.exists()) return null;
          const data = snap.data() as { dataUrl?: string };
          if (typeof data.dataUrl === 'string' && data.dataUrl.length > 0) {
            photoCacheRef.current.set(cacheKey, data.dataUrl);
            return data.dataUrl;
          }
          return null;
        } catch (error) {
          const info = buildFirestoreErrorInfo(error, OperationType.GET, photoPath);
          console.error('Firestore Error:', JSON.stringify(info));
          return null;
        } finally {
          inflightPhotosRef.current.delete(cacheKey);
        }
      })();

      inflightPhotosRef.current.set(cacheKey, fetchPromise);
      return fetchPromise;
    },
    [],
  );

  // Auth actions
  const continueAsGuest = useCallback(async (): Promise<AuthActionResult> => {
    const ready = await ensureFirebaseInitialized();
    const firebaseAuth = getFirebaseAuth();
    if (!ready || !firebaseAuth) {
      const message = getFirebaseConfigErrorMessage();
      syncErrorSourceRef.current = 'config';
      setSyncError(message);
      return { ok: false, error: message };
    }
    syncErrorSourceRef.current = null;
    setSyncError(null);
    const projectId = getFirebaseProjectId();
    try {
      const cred = await signInAnonymously(firebaseAuth);
      const seq = ++authSeqRef.current;
      currentUidRef.current = cred.user.uid;
      setIsAdmin(false);
      setUserProfile(null);
      setAdminCheckDone(false);
      setUser(cred.user);
      setNeedsAnonymousAuthSetup(false);
      setIsOffline(false);
      await cred.user.getIdToken();
      const adminFlag = await checkAdminDoc(cred.user.uid);
      if (seq === authSeqRef.current && firebaseAuth.currentUser?.uid === cred.user.uid) {
        setIsAdmin(adminFlag);
        setAdminCheckDone(true);
      }
      return { ok: true, isAdmin: adminFlag };
    } catch (error) {
      if (isAuthSetupError(error)) {
        setNeedsAnonymousAuthSetup(true);
        console.warn(
          `CivicLens: Anonymous authentication is disabled in Firebase project "${projectId}". Enable it in Firebase Console > Authentication > Sign-in method.`,
        );
      } else if (isOfflineError(error)) {
        setIsOffline(true);
      }
      const message = formatAuthError(error, 'guest', projectId);
      syncErrorSourceRef.current = 'action';
      setSyncError(message);
      return { ok: false, error: message };
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const ready = await ensureFirebaseInitialized();
      const firebaseAuth = getFirebaseAuth();
      if (!ready || !firebaseAuth) {
        const message = getFirebaseConfigErrorMessage();
        syncErrorSourceRef.current = 'config';
        setSyncError(message);
        return { ok: false, error: message };
      }
      syncErrorSourceRef.current = null;
      setSyncError(null);
      const projectId = getFirebaseProjectId();
      try {
        const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
        const seq = ++authSeqRef.current;
        currentUidRef.current = cred.user.uid;
        setIsAdmin(false);
        setUserProfile(null);
        setAdminCheckDone(false);
        setUser(cred.user);
        setNeedsAnonymousAuthSetup(false);
        setIsOffline(false);
        await cred.user.getIdToken();
        const [adminFlag, profile] = await Promise.all([
          checkAdminDoc(cred.user.uid),
          fetchUserProfile(cred.user.uid),
        ]);
        if (seq === authSeqRef.current && firebaseAuth.currentUser?.uid === cred.user.uid) {
          setIsAdmin(adminFlag);
          setUserProfile(profile);
          setAdminCheckDone(true);
        }
        return { ok: true, isAdmin: adminFlag };
      } catch (error) {
        if (isOfflineError(error)) {
          setIsOffline(true);
        }
        return {
          ok: false,
          error: formatAuthError(error, 'login', projectId),
        };
      }
    },
    [],
  );

  const registerWithEmail = useCallback(
    async (input: RegisterInput): Promise<AuthActionResult> => {
      const ready = await ensureFirebaseInitialized();
      const firebaseAuth = getFirebaseAuth();
      const firestoreDb = getDb();
      if (!ready || !firebaseAuth || !firestoreDb) {
        const message = getFirebaseConfigErrorMessage();
        setSyncError(message);
        return { ok: false, error: message };
      }
      setSyncError(null);
      const projectId = getFirebaseProjectId();
      const normalizedEmail = input.email.trim().toLowerCase();
      const trimmedName = input.fullName.trim().slice(0, 100);
      const trimmedPhone = input.phone.trim().slice(0, 30);
      const currentUser = firebaseAuth.currentUser;
      const linkingGuest = Boolean(currentUser && currentUser.isAnonymous);

      try {
        let resolvedUser: User;
        if (linkingGuest && currentUser) {
          const credential = EmailAuthProvider.credential(normalizedEmail, input.password);
          const linked = await linkWithCredential(currentUser, credential);
          resolvedUser = linked.user;
        } else {
          const created = await createUserWithEmailAndPassword(
            firebaseAuth,
            normalizedEmail,
            input.password,
          );
          resolvedUser = created.user;
        }

        // Save name, phone, and email ONLY in private /users/{uid} — never on public issues.
        const profileRef = doc(firestoreDb, 'users', resolvedUser.uid);
        const existingProfile = await getDoc(profileRef);
        if (existingProfile.exists()) {
          await updateDoc(profileRef, {
            fullName: trimmedName,
            phone: trimmedPhone,
            email: normalizedEmail,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(profileRef, {
            uid: resolvedUser.uid,
            fullName: trimmedName,
            phone: trimmedPhone,
            email: normalizedEmail,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const savedProfile: UserProfile = {
          uid: resolvedUser.uid,
          fullName: trimmedName,
          phone: trimmedPhone,
          email: normalizedEmail,
        };

        const seq = ++authSeqRef.current;
        currentUidRef.current = resolvedUser.uid;
        setIsAdmin(false);
        setAdminCheckDone(false);
        setUser(resolvedUser);
        setUserProfile(savedProfile);
        const adminFlag = await checkAdminDoc(resolvedUser.uid);
        if (seq === authSeqRef.current && firebaseAuth.currentUser?.uid === resolvedUser.uid) {
          setIsAdmin(adminFlag);
          setAdminCheckDone(true);
        }
        setNeedsAnonymousAuthSetup(false);
        setIsOffline(false);

        return { ok: true, linkedGuest: linkingGuest, isAdmin: adminFlag };
      } catch (error) {
        if (isOfflineError(error)) {
          setIsOffline(true);
        }
        return {
          ok: false,
          error: formatAuthError(
            error,
            linkingGuest ? 'link' : 'register',
            projectId,
          ),
        };
      }
    },
    [],
  );

  const signOutUser = useCallback(async () => {
    const firebaseAuth = getFirebaseAuth();
    // Immediately revoke local admin/user UI state before the async signOut completes.
    authSeqRef.current += 1;
    currentUidRef.current = null;
    photoCacheRef.current.clear();
    clearLegacyLocalAuthKeys();
    setUser(null);
    setUserProfile(null);
    setIsAdmin(false);
    setAdminCheckDone(true);
    setRawIssues([]);
    setUpvotedIds(new Set());
    setNeedsAnonymousAuthSetup(false);

    try {
      if (firebaseAuth) {
        await signOut(firebaseAuth);
      }
    } finally {
      if (isFirebaseReady()) {
        syncErrorSourceRef.current = null;
        setSyncError(null);
      } else {
        syncErrorSourceRef.current = 'config';
        setSyncError(getFirebaseConfigErrorMessage());
      }
    }
  }, []);

  const setMunicipalCorporation = useCallback((corp: MunicipalCorporation) => {
    setMunicipalCorporationState(corp);
    try {
      window.localStorage.setItem(CORP_STORAGE_KEY, corp);
    } catch {
      // Ignore
    }
  }, []);

  const updateDepartmentRule = useCallback((category: IssueCategory, rule: DepartmentRule) => {
    setDepartmentMapping((prev) => ({ ...prev, [category]: rule }));
  }, []);

  const resetDepartmentMapping = useCallback(() => {
    setDepartmentMapping(DEFAULT_DEPARTMENT_MAPPING);
  }, []);

  const clearStorageError = useCallback(() => {
    syncErrorSourceRef.current = null;
    setSyncError(null);
  }, []);

  const retrySync = useCallback(() => {
    syncErrorSourceRef.current = null;
    setSyncError(null);
    setIsOffline(!navigator.onLine);
    setSyncAttempt((prev) => prev + 1);
  }, []);

  const getIssueById = useCallback(
    (id: string) => issues.find((issue) => issue.id.toLowerCase() === id.toLowerCase()),
    [issues],
  );

  const ensureAuthenticatedUid = useCallback(async (): Promise<string> => {
    const ready = await ensureFirebaseInitialized();
    const firebaseAuth = getFirebaseAuth();
    if (!ready || !firebaseAuth) {
      throw new Error(getFirebaseConfigErrorMessage());
    }
    // Wait for Firebase Auth to finish restoring any existing session before checking currentUser.
    await firebaseAuth.authStateReady();
    let activeUser = firebaseAuth.currentUser;
    if (!activeUser) {
      const cred = await signInAnonymously(firebaseAuth);
      activeUser = cred.user;
      setUser(activeUser);
      setNeedsAnonymousAuthSetup(false);
    }
    // Guarantee the auth JWT is ready for Firestore security rules evaluation.
    await activeUser.getIdToken();
    return activeUser.uid;
  }, []);

  const addIssue = useCallback(
    async (input: NewIssueInput): Promise<Issue> => {
      const ready = await ensureFirebaseInitialized();
      const firebaseAuth = getFirebaseAuth();
      const firestoreDb = getDb();
      if (!ready || !firebaseAuth || !firestoreDb) {
        const msg = getFirebaseConfigErrorMessage();
        setSyncError(msg);
        throw new Error(msg);
      }
      setSyncError(null);
      let activeUid: string;
      try {
        activeUid = await ensureAuthenticatedUid();
      } catch (err) {
        if (isAuthSetupError(err)) {
          setNeedsAnonymousAuthSetup(true);
        }
        const msg = formatUserFriendlyFirebaseError(
          err,
          'Please sign in or continue as a guest before submitting a report.',
        );
        setSyncError(msg);
        throw new Error(msg);
      }

      const now = new Date();
      const suffix = Math.floor(1000 + Math.random() * 8999);
      const id = `CL-${Date.now().toString(36).slice(-3).toUpperCase()}${suffix}`;
      const dateLabel = formatReadableDate(now);
      const timestamp = input.capturedAt || formatReadableTimestamp(now);
      // Public issues NEVER store real names, emails, or phone numbers.
      const reporterLabel = firebaseAuth.currentUser?.isAnonymous
        ? 'Guest Citizen'
        : 'Registered Citizen';
      const department = (
        input.department?.trim() ||
        resolveDepartment(input.category, municipalCorporation, departmentMapping)
      ).slice(0, 120);

      const initialEvent: TimelineEvent = {
        id: `ev-${id}-${Date.now()}`,
        status: IssueStatus.PENDING,
        label: 'Reported',
        timestamp,
        actor: 'Citizen',
        note: `Assigned to ${department}. ${
          input.captureSource === 'camera' && input.locationVerified
            ? 'Captured in-app with verified GPS.'
            : 'Uploaded from gallery (location not verified).'
        }`,
      };

      // Pre-flight validation mirroring firestore.rules (fail clearly before writing).
      const trimmedTitle = input.title.trim();
      const trimmedDescription = input.description.trim();
      const trimmedLocation = input.location.trim();
      const trimmedDistrict = (input.district.trim() || 'Central District');
      const trimmedReason = input.severityReason?.trim() || '';

      if (trimmedTitle.length < 5 || trimmedTitle.length > 120) {
        throw new Error('Title must be between 5 and 120 characters.');
      }
      if (trimmedDescription.length < 15 || trimmedDescription.length > 1500) {
        throw new Error('Description must be between 15 and 1500 characters.');
      }
      if (trimmedLocation.length < 1 || trimmedLocation.length > 250) {
        throw new Error('Street address must be between 1 and 250 characters.');
      }
      if (trimmedDistrict.length > 120) {
        throw new Error('Ward / District must be 120 characters or fewer.');
      }
      if (trimmedReason.length > 300) {
        throw new Error('Severity reason must be 300 characters or fewer.');
      }
      if (
        !Number.isFinite(input.lat) ||
        input.lat < -90 ||
        input.lat > 90 ||
        !Number.isFinite(input.lng) ||
        input.lng < -180 ||
        input.lng > 180
      ) {
        throw new Error('Map coordinates must be valid latitude (-90..90) and longitude (-180..180).');
      }

      // Compress before-photo separately so issue metadata stays tiny and photo stays well under 1 MB.
      const rawImage = input.imageUrl?.trim() || '';
      const isUploadedDataUrl = rawImage.startsWith('data:image/');
      let compressedBeforePhoto = '';
      let beforePhotoMime: 'image/jpeg' | 'image/webp' | 'image/png' | null = null;
      if (isUploadedDataUrl) {
        compressedBeforePhoto = await compressDataUrlForFirestore(rawImage);
        beforePhotoMime = detectMimeType(compressedBeforePhoto);
        if (!beforePhotoMime) {
          const msg = 'Unsupported image format. Please capture a photo or upload a JPG, PNG, or WebP image.';
          setSyncError(msg);
          throw new Error(msg);
        }
        if (compressedBeforePhoto.length > MAX_PHOTO_DOC_BYTES) {
          const msg = 'Compressed photo is still too large for Firestore (must be under 750 KB). Please try a smaller photo.';
          setSyncError(msg);
          throw new Error(msg);
        }
      }

      const fallbackPhotoUrl = !isUploadedDataUrl
        ? (rawImage || CATEGORY_IMAGES[input.category]).slice(0, 500)
        : undefined;

      const issueDocData = stripUndefined({
        id,
        title: trimmedTitle,
        description: trimmedDescription,
        category: input.category,
        department,
        status: IssueStatus.PENDING,
        severity: input.severity,
        severityReason: trimmedReason || undefined,
        aiAnalyzed: Boolean(input.aiAnalyzed),
        captureSource: input.captureSource ?? 'gallery',
        capturedAt: timestamp.slice(0, 80),
        gpsAccuracyMeters:
          typeof input.gpsAccuracyMeters === 'number' && Number.isFinite(input.gpsAccuracyMeters)
            ? Math.min(100000, Math.max(0, Math.round(input.gpsAccuracyMeters)))
            : undefined,
        locationVerified: Boolean(input.locationVerified),
        location: trimmedLocation,
        district: trimmedDistrict,
        lat: input.lat,
        lng: input.lng,
        coordinates: formatCoordinates(input.lat, input.lng),
        reportedBy: reporterLabel,
        reportedByUid: activeUid,
        reportedDate: dateLabel,
        updatedDate: dateLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        upvotes: 1,
        hasBeforePhoto: isUploadedDataUrl,
        hasAfterPhoto: false,
        beforePhotoUrl: fallbackPhotoUrl,
        reopenedCount: 0,
        timeline: [initialEvent],
      });

      const batchPaths = [
        `issues/${id}`,
        `issues/${id}/upvotes/${activeUid}`,
        `users/${activeUid}/upvotes/${id}`,
      ];

      const batch = writeBatch(firestoreDb);
      const issueRef = doc(firestoreDb, 'issues', id);
      const issueUpvoteRef = doc(firestoreDb, 'issues', id, 'upvotes', activeUid);
      const userUpvoteRef = doc(firestoreDb, 'users', activeUid, 'upvotes', id);

      batch.set(issueRef, issueDocData);
      batch.set(issueUpvoteRef, {
        issueId: id,
        userId: activeUid,
        createdAt: serverTimestamp(),
      });
      batch.set(userUpvoteRef, {
        issueId: id,
        userId: activeUid,
        createdAt: serverTimestamp(),
      });

      if (isUploadedDataUrl && compressedBeforePhoto && beforePhotoMime) {
        batchPaths.push(`issues/${id}/photos/before`);
        const photoRef = doc(firestoreDb, 'issues', id, 'photos', 'before');
        batch.set(photoRef, {
          issueId: id,
          kind: 'before',
          dataUrl: compressedBeforePhoto,
          mimeType: beforePhotoMime,
          byteSize: compressedBeforePhoto.length,
          uploadedByUid: activeUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        if (compressedBeforePhoto) {
          photoCacheRef.current.set(`${id}:before`, compressedBeforePhoto);
        }
      } catch (error) {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.CREATE,
          `issues/${id}`,
          batchPaths,
        );
        console.error('Firestore Error:', JSON.stringify(info));
        const friendly = formatUserFriendlyFirebaseError(
          error,
          'Could not save your issue to Firestore. Please try again.',
          { operation: OperationType.CREATE, path: batchPaths.join(', ') },
        );
        syncErrorSourceRef.current = 'action';
        setSyncError(friendly);
        throw new Error(friendly);
      }

      return {
        id,
        title: issueDocData.title as string,
        description: issueDocData.description as string,
        category: input.category,
        department,
        status: IssueStatus.PENDING,
        severity: input.severity,
        severityReason: issueDocData.severityReason as string | undefined,
        aiAnalyzed: Boolean(input.aiAnalyzed),
        captureSource: input.captureSource ?? 'gallery',
        capturedAt: issueDocData.capturedAt as string,
        gpsAccuracyMeters: issueDocData.gpsAccuracyMeters as number | undefined,
        locationVerified: Boolean(input.locationVerified),
        location: issueDocData.location as string,
        district: issueDocData.district as string,
        lat: input.lat,
        lng: input.lng,
        coordinates: issueDocData.coordinates as string,
        reportedBy: reporterLabel,
        reportedByUid: activeUid,
        reportedDate: dateLabel,
        updatedDate: dateLabel,
        createdAtMs: now.getTime(),
        upvotes: 1,
        upvotedByMe: true,
        imageUrl: compressedBeforePhoto || fallbackPhotoUrl || '',
        hasBeforePhoto: isUploadedDataUrl,
        hasAfterPhoto: false,
        isMine: true,
        reopenedCount: 0,
        timeline: [initialEvent],
      };
    },
    [ensureAuthenticatedUid, municipalCorporation, departmentMapping],
  );

  const toggleUpvote = useCallback(
    async (id: string) => {
      const ready = await ensureFirebaseInitialized();
      const firestoreDb = getDb();
      if (!ready || !firestoreDb) {
        setSyncError(getFirebaseConfigErrorMessage());
        return;
      }
      if (pendingUpvotesRef.current.has(id)) return;
      pendingUpvotesRef.current.add(id);

      try {
        const activeUid = await ensureAuthenticatedUid();
        const currentlyUpvoted = upvotedIds.has(id);

        const batch = writeBatch(firestoreDb);
        const issueRef = doc(firestoreDb, 'issues', id);
        const issueUpvoteRef = doc(firestoreDb, 'issues', id, 'upvotes', activeUid);
        const userUpvoteRef = doc(firestoreDb, 'users', activeUid, 'upvotes', id);

        if (currentlyUpvoted) {
          batch.delete(issueUpvoteRef);
          batch.delete(userUpvoteRef);
          batch.update(issueRef, {
            upvotes: increment(-1),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(issueUpvoteRef, {
            issueId: id,
            userId: activeUid,
            createdAt: serverTimestamp(),
          });
          batch.set(userUpvoteRef, {
            issueId: id,
            userId: activeUid,
            createdAt: serverTimestamp(),
          });
          batch.update(issueRef, {
            upvotes: increment(1),
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (error) {
        const failedUid = getFirebaseAuth()?.currentUser?.uid || '?';
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.UPDATE,
          `issues/${id}/upvotes`,
          [`issues/${id}`, `issues/${id}/upvotes/${failedUid}`, `users/${failedUid}/upvotes/${id}`],
        );
        console.error('Firestore Error:', JSON.stringify(info));
        syncErrorSourceRef.current = 'action';
        setSyncError(
          formatUserFriendlyFirebaseError(
            error,
            'Could not update your upvote right now. Please try again.',
            { operation: OperationType.UPDATE, path: `issues/${id}/upvotes` },
          ),
        );
      } finally {
        pendingUpvotesRef.current.delete(id);
      }
    },
    [ensureAuthenticatedUid, upvotedIds],
  );

  const updateIssueStatus = useCallback(
    async (
      id: string,
      nextStatus: IssueStatus,
      options?: StatusUpdateOptions,
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!effectiveIsAdmin) {
        return { ok: false, error: 'Only administrators can change issue status.' };
      }

      const ready = await ensureFirebaseInitialized();
      const firebaseAuth = getFirebaseAuth();
      const firestoreDb = getDb();
      if (!ready || !firebaseAuth || !firestoreDb) {
        const msg = getFirebaseConfigErrorMessage();
        syncErrorSourceRef.current = 'config';
        setSyncError(msg);
        return { ok: false, error: msg };
      }

      const activeUid = firebaseAuth.currentUser?.uid;
      if (!activeUid) {
        return { ok: false, error: 'Please sign in as an administrator.' };
      }

      let target = rawIssues.find((issue) => issue.id === id);
      if (!target) {
        try {
          const snap = await getDoc(doc(firestoreDb, 'issues', id));
          if (!snap.exists()) {
            return { ok: false, error: 'Issue not found.' };
          }
          const data = snap.data() as RawFirestoreIssue;
          target = {
            ...data,
            id: data.id || snap.id,
            timeline: Array.isArray(data.timeline) ? data.timeline : [],
          };
        } catch (err) {
          const friendly = formatUserFriendlyFirebaseError(
            err,
            'Could not load issue details from Firestore.',
            { operation: OperationType.GET, path: `issues/${id}` },
          );
          syncErrorSourceRef.current = 'action';
          setSyncError(friendly);
          return { ok: false, error: friendly };
        }
      }

      if (
        nextStatus === IssueStatus.RESOLVED &&
        !options?.afterImageUrl &&
        !target.hasAfterPhoto
      ) {
        return {
          ok: false,
          error: 'An "after" photo is required before marking an issue as Completed.',
        };
      }

      const now = new Date();
      const dateLabel = formatReadableDate(now);
      const timestamp = formatReadableTimestamp(now);

      const newEvent: TimelineEvent = {
        id: `ev-${id}-${Date.now()}`,
        status: nextStatus,
        label:
          nextStatus === IssueStatus.IN_PROGRESS
            ? 'Reviewed & Assigned'
            : nextStatus === IssueStatus.RESOLVED
              ? 'Completed'
              : nextStatus,
        timestamp,
        actor: options?.actor || 'Administrator',
        note:
          options?.note?.trim() ||
          (nextStatus === IssueStatus.IN_PROGRESS
            ? `Reviewed and assigned to ${target.department} for inspection and repair.`
            : nextStatus === IssueStatus.RESOLVED
              ? 'Completed and verified with evidence photo.'
              : 'Status returned to pending review.'),
      };

      const batch = writeBatch(firestoreDb);
      const issueRef = doc(firestoreDb, 'issues', id);

      let compressedAfterPhoto = '';
      if (nextStatus === IssueStatus.RESOLVED && options?.afterImageUrl) {
        compressedAfterPhoto = await compressDataUrlForFirestore(options.afterImageUrl);
        const afterMime = detectMimeType(compressedAfterPhoto);
        if (!afterMime) {
          return {
            ok: false,
            error: 'Unsupported after-photo format. Please upload a JPG, PNG, or WebP image.',
          };
        }
        if (compressedAfterPhoto.length > MAX_PHOTO_DOC_BYTES) {
          return {
            ok: false,
            error: 'Compressed after-photo is still too large (must be under 750 KB). Please try another image.',
          };
        }

        const afterPhotoRef = doc(firestoreDb, 'issues', id, 'photos', 'after');
        const existingAfterSnap = await getDoc(afterPhotoRef);

        if (existingAfterSnap.exists()) {
          batch.update(afterPhotoRef, {
            dataUrl: compressedAfterPhoto,
            mimeType: afterMime,
            byteSize: compressedAfterPhoto.length,
            uploadedByUid: activeUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(afterPhotoRef, {
            issueId: id,
            kind: 'after',
            dataUrl: compressedAfterPhoto,
            mimeType: afterMime,
            byteSize: compressedAfterPhoto.length,
            uploadedByUid: activeUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const updatePayload: Record<string, unknown> = {
        status: nextStatus,
        updatedDate: dateLabel,
        updatedAt: serverTimestamp(),
        timeline: [...target.timeline, newEvent].slice(-50),
      };

      if (nextStatus === IssueStatus.RESOLVED) {
        updatePayload.hasAfterPhoto = true;
        if (options?.note?.trim()) {
          updatePayload.resolutionNote = options.note.trim().slice(0, 600);
        }
      }

      batch.update(issueRef, updatePayload);

      try {
        await batch.commit();
        if (compressedAfterPhoto) {
          photoCacheRef.current.set(`${id}:after`, compressedAfterPhoto);
        }
        return { ok: true };
      } catch (error) {
        const statusPaths =
          nextStatus === IssueStatus.RESOLVED && options?.afterImageUrl
            ? [`issues/${id}`, `issues/${id}/photos/after`]
            : [`issues/${id}`];
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.UPDATE,
          `issues/${id}`,
          statusPaths,
        );
        console.error('Firestore Error:', JSON.stringify(info));
        const friendly = formatUserFriendlyFirebaseError(
          error,
          'Could not update issue status in Firestore.',
          { operation: OperationType.UPDATE, path: statusPaths.join(', ') },
        );
        syncErrorSourceRef.current = 'action';
        setSyncError(friendly);
        return { ok: false, error: friendly };
      }
    },
    [effectiveIsAdmin, rawIssues],
  );

  const updateIssueDepartment = useCallback(
    async (id: string, nextDepartment: string): Promise<{ ok: boolean; error?: string }> => {
      const ready = await ensureFirebaseInitialized();
      const firestoreDb = getDb();
      if (!ready || !firestoreDb) {
        const msg = getFirebaseConfigErrorMessage();
        syncErrorSourceRef.current = 'config';
        setSyncError(msg);
        return { ok: false, error: msg };
      }
      if (!effectiveIsAdmin) {
        return { ok: false, error: 'Only administrators can reassign departments.' };
      }

      let target = rawIssues.find((issue) => issue.id === id);
      if (!target) {
        try {
          const snap = await getDoc(doc(firestoreDb, 'issues', id));
          if (!snap.exists()) {
            return { ok: false, error: 'Issue not found.' };
          }
          const data = snap.data() as RawFirestoreIssue;
          target = {
            ...data,
            id: data.id || snap.id,
            timeline: Array.isArray(data.timeline) ? data.timeline : [],
          };
        } catch (err) {
          const friendly = formatUserFriendlyFirebaseError(
            err,
            'Could not load issue details from Firestore.',
            { operation: OperationType.GET, path: `issues/${id}` },
          );
          syncErrorSourceRef.current = 'action';
          setSyncError(friendly);
          return { ok: false, error: friendly };
        }
      }

      const trimmedDept = nextDepartment.trim().slice(0, 120);
      if (!trimmedDept || trimmedDept === target.department) {
        return { ok: true };
      }

      const now = new Date();
      const dateLabel = formatReadableDate(now);
      const timestamp = formatReadableTimestamp(now);

      const newEvent: TimelineEvent = {
        id: `ev-${id}-${Date.now()}`,
        status: target.status,
        label: 'Department Updated',
        timestamp,
        actor: 'Administrator',
        note: `Reassigned from ${target.department} to ${trimmedDept}.`,
      };

      const batch = writeBatch(firestoreDb);
      batch.update(doc(firestoreDb, 'issues', id), {
        department: trimmedDept,
        updatedDate: dateLabel,
        updatedAt: serverTimestamp(),
        timeline: [...target.timeline, newEvent].slice(-50),
      });

      try {
        await batch.commit();
        return { ok: true };
      } catch (error) {
        const info = buildFirestoreErrorInfo(error, OperationType.UPDATE, `issues/${id}`);
        console.error('Firestore Error:', JSON.stringify(info));
        const friendly = formatUserFriendlyFirebaseError(
          error,
          'Could not reassign department right now.',
          { operation: OperationType.UPDATE, path: `issues/${id}` },
        );
        syncErrorSourceRef.current = 'action';
        setSyncError(friendly);
        return { ok: false, error: friendly };
      }
    },
    [effectiveIsAdmin, rawIssues],
  );

  const reopenIssue = useCallback(
    async (id: string, reason?: string): Promise<{ ok: boolean; error?: string }> => {
      const ready = await ensureFirebaseInitialized();
      const firestoreDb = getDb();
      if (!ready || !firestoreDb) {
        const msg = getFirebaseConfigErrorMessage();
        syncErrorSourceRef.current = 'config';
        setSyncError(msg);
        return { ok: false, error: msg };
      }
      let target = rawIssues.find((issue) => issue.id === id);
      if (!target) {
        try {
          const snap = await getDoc(doc(firestoreDb, 'issues', id));
          if (!snap.exists()) {
            return { ok: false, error: 'Issue not found.' };
          }
          const data = snap.data() as RawFirestoreIssue;
          target = {
            ...data,
            id: data.id || snap.id,
            timeline: Array.isArray(data.timeline) ? data.timeline : [],
          };
        } catch (err) {
          const friendly = formatUserFriendlyFirebaseError(
            err,
            'Could not load issue details from Firestore.',
            { operation: OperationType.GET, path: `issues/${id}` },
          );
          syncErrorSourceRef.current = 'action';
          setSyncError(friendly);
          return { ok: false, error: friendly };
        }
      }
      if (target.status !== IssueStatus.RESOLVED) {
        return { ok: false, error: 'Only completed issues can be reopened.' };
      }
      if (target.timeline.length >= 50) {
        return {
          ok: false,
          error: 'This issue has reached the maximum timeline history limit and must be reviewed by an administrator.',
        };
      }

      const now = new Date();
      const dateLabel = formatReadableDate(now);
      const timestamp = formatReadableTimestamp(now);

      const reopenEvent: TimelineEvent = {
        id: `ev-${id}-${Date.now()}`,
        status: IssueStatus.PENDING,
        label: 'Reopened',
        timestamp,
        actor: 'Citizen',
        note:
          reason?.trim() ||
          'Citizen reopened this completed issue for further inspection.',
      };

      const batch = writeBatch(firestoreDb);
      const issueRef = doc(firestoreDb, 'issues', id);
      batch.update(issueRef, {
        status: IssueStatus.PENDING,
        updatedDate: dateLabel,
        updatedAt: serverTimestamp(),
        reopenedCount: (target.reopenedCount ?? 0) + 1,
        timeline: [...target.timeline, reopenEvent],
      });

      try {
        await batch.commit();
        return { ok: true };
      } catch (error) {
        const info = buildFirestoreErrorInfo(error, OperationType.UPDATE, `issues/${id}`);
        console.error('Firestore Error:', JSON.stringify(info));
        const friendly = formatUserFriendlyFirebaseError(
          error,
          'Could not reopen this issue right now. Please try again.',
        );
        syncErrorSourceRef.current = 'action';
        setSyncError(friendly);
        return { ok: false, error: friendly };
      }
    },
    [rawIssues],
  );

  const findNearbyDuplicate = useCallback(
    (
      category: IssueCategory,
      lat: number,
      lng: number,
      maxDistanceMeters = 50,
    ): DuplicateMatch | null => {
      let closest: DuplicateMatch | null = null;

      for (const issue of issues) {
        if (issue.category !== category) continue;
        if (issue.status === IssueStatus.RESOLVED) continue;

        const distance = getDistanceMeters(lat, lng, issue.lat, issue.lng);
        if (distance <= maxDistanceMeters) {
          if (!closest || distance < closest.distanceMeters) {
            closest = { issue, distanceMeters: distance };
          }
        }
      }

      return closest;
    },
    [issues],
  );

  const clearAllIssues = useCallback(async () => {
    const ready = await ensureFirebaseInitialized();
    const firestoreDb = getDb();
    if (!ready || !firestoreDb) {
      syncErrorSourceRef.current = 'config';
      setSyncError(getFirebaseConfigErrorMessage());
      return;
    }
    if (!effectiveIsAdmin) {
      syncErrorSourceRef.current = 'action';
      setSyncError('Only administrators can delete issues.');
      return;
    }
    if (rawIssues.length === 0) return;

    const refsToDelete = [];
    for (const item of rawIssues) {
      if (item.hasBeforePhoto) {
        refsToDelete.push(doc(firestoreDb, 'issues', item.id, 'photos', 'before'));
      }
      if (item.hasAfterPhoto) {
        refsToDelete.push(doc(firestoreDb, 'issues', item.id, 'photos', 'after'));
      }
      refsToDelete.push(doc(firestoreDb, 'issues', item.id));
    }

    try {
      const MAX_OPS_PER_BATCH = 400;
      for (let i = 0; i < refsToDelete.length; i += MAX_OPS_PER_BATCH) {
        const batch = writeBatch(firestoreDb);
        for (const ref of refsToDelete.slice(i, i + MAX_OPS_PER_BATCH)) {
          batch.delete(ref);
        }
        await batch.commit();
      }
      photoCacheRef.current.clear();
      syncErrorSourceRef.current = null;
      setSyncError(null);
    } catch (error) {
      const info = buildFirestoreErrorInfo(error, OperationType.DELETE, 'issues');
      console.error('Firestore Error:', JSON.stringify(info));
      syncErrorSourceRef.current = 'action';
      setSyncError(
        formatUserFriendlyFirebaseError(
          error,
          'Could not delete issues right now. Confirm your account is listed in /admins/{uid}.',
        ),
      );
    }
  }, [effectiveIsAdmin, rawIssues]);

  const isLoading = !authReady || (Boolean(uid) && !issuesLoaded);

  return (
    <IssuesContext.Provider
      value={{
        issues,
        authReady,
        adminCheckDone,
        isAdmin: effectiveIsAdmin,
        isGuest,
        userEmail,
        userProfile,
        activeRole,
        userName,
        userId: uid,
        isLoading,
        isOffline,
        syncError,
        needsAnonymousAuthSetup,
        departmentMapping,
        municipalCorporation,
        continueAsGuest,
        signInWithEmail,
        registerWithEmail,
        signOutUser,
        setMunicipalCorporation,
        updateDepartmentRule,
        resetDepartmentMapping,
        storageError: syncError,
        clearStorageError,
        retrySync,
        getIssuePhoto,
        getIssueById,
        addIssue,
        toggleUpvote,
        updateIssueStatus,
        updateIssueDepartment,
        reopenIssue,
        findNearbyDuplicate,
        clearAllIssues,
      }}
    >
      {children}
    </IssuesContext.Provider>
  );
};

export function useIssues(): IssuesContextValue {
  const context = useContext(IssuesContext);
  if (!context) {
    throw new Error('useIssues must be used within an IssuesProvider');
  }
  return context;
}
