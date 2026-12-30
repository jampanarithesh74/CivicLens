import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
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
  auth,
  buildFirestoreErrorInfo,
  db,
  firebaseConfig,
  isOfflineError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  compressDataUrlForFirestore,
  formatCoordinates,
  formatReadableDate,
  formatReadableTimestamp,
  getDistanceMeters,
} from '../utils/geo';

// Local UI preferences only (issue storage lives strictly in Cloud Firestore).
const ROLE_STORAGE_KEY = 'civiclens_active_role_clean_v3';
const USER_NAME_STORAGE_KEY = 'civiclens_user_name_clean_v3';
const DEPT_MAP_STORAGE_KEY = 'civiclens_dept_map_v1';
const CORP_STORAGE_KEY = 'civiclens_municipality_v1';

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
  activeRole: UserRole;
  userName: string;
  userId: string | null;
  isLoading: boolean;
  isOffline: boolean;
  syncError: string | null;
  needsAnonymousAuthSetup: boolean;
  departmentMapping: CategoryDepartmentMap;
  municipalCorporation: MunicipalCorporation;
  setActiveRole: (role: UserRole) => void;
  setUserName: (name: string) => void;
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
  reopenIssue: (id: string, reason?: string) => Promise<void>;
  findNearbyDuplicate: (
    category: IssueCategory,
    lat: number,
    lng: number,
    maxDistanceMeters?: number,
  ) => DuplicateMatch | null;
  clearAllIssues: () => Promise<void>;
}

const IssuesContext = createContext<IssuesContextValue | undefined>(undefined);

function loadInitialRole(): UserRole {
  try {
    const raw = window.localStorage.getItem(ROLE_STORAGE_KEY);
    return raw === UserRole.ADMIN ? UserRole.ADMIN : UserRole.CITIZEN;
  } catch {
    return UserRole.CITIZEN;
  }
}

function loadInitialUserName(): string {
  try {
    return window.localStorage.getItem(USER_NAME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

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

function isAnonymousAuthDisabledError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const raw = error instanceof Error ? error.message : String(error);
  const lower = `${code} ${raw}`.toLowerCase();
  return (
    lower.includes('auth/operation-not-allowed') ||
    lower.includes('auth/admin-restricted-operation') ||
    lower.includes('auth/configuration-not-found')
  );
}

function formatUserFriendlyFirebaseError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (isAnonymousAuthDisabledError(error)) {
    const projectLabel = firebaseConfig.projectId ? ` (${firebaseConfig.projectId})` : '';
    return `Firebase Anonymous Authentication is not enabled yet${projectLabel}. Open Firebase Console → Authentication (click "Get started" if shown) → Sign-in method → enable Anonymous and save, then click Retry.`;
  }
  if (lower.includes('quota exceeded')) {
    return 'Firestore daily quota has been exceeded. It resets daily at midnight Pacific.';
  }
  if (lower.includes('auth/network-request-failed')) {
    return 'Could not reach Firebase Authentication (network-request-failed). Check your internet connection or any ad-blocker/firewall blocking googleapis.com, then click Retry.';
  }
  if (isOfflineError(error)) {
    return 'Unable to reach Cloud Firestore. Check your internet connection and tap Retry.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Permission denied by Firestore security rules. Make sure you are signed in and rules are deployed.';
  }
  return fallback;
}

function detectMimeType(dataUrl: string): 'image/jpeg' | 'image/webp' | 'image/png' {
  if (dataUrl.startsWith('data:image/webp')) return 'image/webp';
  if (dataUrl.startsWith('data:image/png')) return 'image/png';
  return 'image/jpeg';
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

export const IssuesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [rawIssues, setRawIssues] = useState<RawFirestoreIssue[]>([]);
  const [upvotedIds, setUpvotedIds] = useState<Set<string>>(new Set());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [issuesLoaded, setIssuesLoaded] = useState(false);
  const [syncAttempt, setSyncAttempt] = useState(0);

  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [needsAnonymousAuthSetup, setNeedsAnonymousAuthSetup] = useState(false);

  const [activeRole, setActiveRoleState] = useState<UserRole>(loadInitialRole);
  const [userName, setUserNameState] = useState<string>(loadInitialUserName);
  const [departmentMapping, setDepartmentMapping] = useState<CategoryDepartmentMap>(loadInitialDeptMap);
  const [municipalCorporation, setMunicipalCorporationState] =
    useState<MunicipalCorporation>(loadInitialCorporation);

  const photoCacheRef = useRef<Map<string, string>>(new Map());
  const inflightPhotosRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const pendingUpvotesRef = useRef<Set<string>>(new Set());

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

  // Persist local UI preferences (not issues)
  useEffect(() => {
    try {
      window.localStorage.setItem(DEPT_MAP_STORAGE_KEY, JSON.stringify(departmentMapping));
    } catch {
      // Ignore preference storage errors
    }
  }, [departmentMapping]);

  // Sign in anonymously so every user has a verified Firebase Auth UID
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!active) return;

      if (currentUser) {
        setUser(currentUser);
        setNeedsAnonymousAuthSetup(false);
        setAuthReady(true);
        const conn = await testFirestoreConnection();
        if (active) {
          setIsOffline(conn.offline);
        }
        return;
      }

      try {
        const cred = await signInAnonymously(auth);
        if (!active) return;
        setUser(cred.user);
        setNeedsAnonymousAuthSetup(false);
        setIsOffline(false);
        setSyncError(null);
      } catch (err) {
        if (!active) return;
        const disabled = isAnonymousAuthDisabledError(err);
        const offline = isOfflineError(err);
        if (disabled) {
          setNeedsAnonymousAuthSetup(true);
          console.warn(
            `CivicLens: Anonymous authentication is disabled in Firebase project "${firebaseConfig.projectId}". Enable it in Firebase Console > Authentication > Sign-in method.`,
          );
        } else if (offline) {
          setIsOffline(true);
          console.warn(
            'CivicLens: Network request to Firebase Authentication failed. Check your connection or ad-blocker/firewall settings, then click Retry.',
          );
        } else {
          console.error('Anonymous auth error:', err);
        }
        setSyncError(
          formatUserFriendlyFirebaseError(
            err,
            'Could not start an anonymous CivicLens session. Tap Retry to reconnect.',
          ),
        );
      } finally {
        if (active) {
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [syncAttempt]);

  // Real-time Firestore listener for all public civic issues (metadata only)
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) {
      if (authReady && !uid) {
        setIssuesLoaded(true);
      }
      return;
    }

    const issuesQuery = query(
      collection(db, 'issues'),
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
          const aMs = a.createdAt?.toMillis?.() ?? 0;
          const bMs = b.createdAt?.toMillis?.() ?? 0;
          return bMs - aMs;
        });

        setRawIssues(list);
        setIssuesLoaded(true);
        if (!snapshot.metadata.fromCache) {
          setIsOffline(false);
        }
        setSyncError(null);
      },
      (error) => {
        const info = buildFirestoreErrorInfo(error, OperationType.LIST, 'issues');
        console.error('Firestore Error:', JSON.stringify(info));
        setIssuesLoaded(true);
        if (isOfflineError(error)) {
          setIsOffline(true);
        }
        setSyncError(
          formatUserFriendlyFirebaseError(
            error,
            'Could not load civic issues from Cloud Firestore. Tap Retry to try again.',
          ),
        );
      },
    );

    return unsubscribe;
  }, [authReady, uid, syncAttempt]);

  // Real-time single listener for the current user's upvoted issue IDs
  useEffect(() => {
    if (!authReady || !uid) {
      setUpvotedIds(new Set());
      return;
    }

    const upvotesQuery = query(
      collection(db, 'users', uid, 'upvotes'),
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

      const currentUid = auth.currentUser?.uid;
      if (!currentUid) return null;

      const fetchPromise = (async () => {
        const photoPath = `issues/${issueId}/photos/${kind}`;
        try {
          const snap = await getDoc(doc(db, 'issues', issueId, 'photos', kind));
          if (!snap.exists()) return null;
          const data = snap.data() as { dataUrl?: string };
          if (typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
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

  const setActiveRole = useCallback((role: UserRole) => {
    setActiveRoleState(role);
    try {
      window.localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch {
      // Ignore
    }
  }, []);

  const setUserName = useCallback((name: string) => {
    const trimmed = name.trim();
    setUserNameState(trimmed);
    try {
      window.localStorage.setItem(USER_NAME_STORAGE_KEY, trimmed);
    } catch {
      // Ignore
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
    setSyncError(null);
  }, []);

  const retrySync = useCallback(() => {
    setSyncError(null);
    setIsOffline(!navigator.onLine);
    setSyncAttempt((prev) => prev + 1);
  }, []);

  const getIssueById = useCallback(
    (id: string) => issues.find((issue) => issue.id.toLowerCase() === id.toLowerCase()),
    [issues],
  );

  const ensureAuthenticatedUid = useCallback(async (): Promise<string> => {
    if (auth.currentUser?.uid) return auth.currentUser.uid;
    const cred = await signInAnonymously(auth);
    setUser(cred.user);
    return cred.user.uid;
  }, []);

  const addIssue = useCallback(
    async (input: NewIssueInput): Promise<Issue> => {
      setSyncError(null);
      let activeUid: string;
      try {
        activeUid = await ensureAuthenticatedUid();
      } catch (err) {
        if (isAnonymousAuthDisabledError(err)) {
          setNeedsAnonymousAuthSetup(true);
        }
        const msg = formatUserFriendlyFirebaseError(
          err,
          'Unable to authenticate session before submitting. Tap Retry and try again.',
        );
        setSyncError(msg);
        throw new Error(msg);
      }

      const now = new Date();
      const suffix = Math.floor(1000 + Math.random() * 8999);
      const id = `CL-${Date.now().toString(36).slice(-3).toUpperCase()}${suffix}`;
      const dateLabel = formatReadableDate(now);
      const timestamp = input.capturedAt || formatReadableTimestamp(now);
      const reporter = (input.reportedBy?.trim() || userName || 'Citizen').slice(0, 80);
      const department = (
        input.department?.trim() ||
        resolveDepartment(input.category, municipalCorporation, departmentMapping)
      ).slice(0, 120);

      const initialEvent: TimelineEvent = {
        id: `ev-${id}-${Date.now()}`,
        status: IssueStatus.PENDING,
        label: 'Reported',
        timestamp,
        actor: reporter,
        note: `Assigned to ${department}. ${
          input.captureSource === 'camera' && input.locationVerified
            ? 'Captured in-app with verified GPS.'
            : 'Uploaded from gallery (location not verified).'
        }`,
      };

      // Compress before-photo separately so issue metadata stays tiny and photo stays well under 1 MB.
      const rawImage = input.imageUrl?.trim() || '';
      const isUploadedDataUrl = rawImage.startsWith('data:image/');
      let compressedBeforePhoto = '';
      if (isUploadedDataUrl) {
        compressedBeforePhoto = await compressDataUrlForFirestore(rawImage);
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
        title: input.title.trim().slice(0, 120),
        description: input.description.trim().slice(0, 1500),
        category: input.category,
        department,
        status: IssueStatus.PENDING,
        severity: input.severity,
        severityReason: input.severityReason?.trim()
          ? input.severityReason.trim().slice(0, 300)
          : undefined,
        aiAnalyzed: Boolean(input.aiAnalyzed),
        captureSource: input.captureSource ?? 'gallery',
        capturedAt: timestamp.slice(0, 80),
        gpsAccuracyMeters:
          typeof input.gpsAccuracyMeters === 'number' && Number.isFinite(input.gpsAccuracyMeters)
            ? Math.min(100000, Math.max(0, Math.round(input.gpsAccuracyMeters)))
            : undefined,
        locationVerified: Boolean(input.locationVerified),
        location: input.location.trim().slice(0, 250),
        district: (input.district.trim() || 'Central District').slice(0, 120),
        lat: input.lat,
        lng: input.lng,
        coordinates: formatCoordinates(input.lat, input.lng),
        reportedBy: reporter,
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

      const batch = writeBatch(db);
      const issueRef = doc(db, 'issues', id);
      const issueUpvoteRef = doc(db, 'issues', id, 'upvotes', activeUid);
      const userUpvoteRef = doc(db, 'users', activeUid, 'upvotes', id);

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

      if (isUploadedDataUrl && compressedBeforePhoto) {
        const photoRef = doc(db, 'issues', id, 'photos', 'before');
        batch.set(photoRef, {
          issueId: id,
          kind: 'before',
          dataUrl: compressedBeforePhoto,
          mimeType: detectMimeType(compressedBeforePhoto),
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
        const info = buildFirestoreErrorInfo(error, OperationType.CREATE, `issues/${id}`);
        console.error('Firestore Error:', JSON.stringify(info));
        const friendly = formatUserFriendlyFirebaseError(
          error,
          'Could not save your issue to Firestore. Please try again.',
        );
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
        reportedBy: reporter,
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
    [ensureAuthenticatedUid, userName, municipalCorporation, departmentMapping],
  );

  const toggleUpvote = useCallback(
    async (id: string) => {
      if (pendingUpvotesRef.current.has(id)) return;
      pendingUpvotesRef.current.add(id);

      try {
        const activeUid = await ensureAuthenticatedUid();
        const currentlyUpvoted = upvotedIds.has(id);

        const batch = writeBatch(db);
        const issueRef = doc(db, 'issues', id);
        const issueUpvoteRef = doc(db, 'issues', id, 'upvotes', activeUid);
        const userUpvoteRef = doc(db, 'users', activeUid, 'upvotes', id);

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
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.UPDATE,
          `issues/${id}/upvotes`,
        );
        console.error('Firestore Error:', JSON.stringify(info));
        setSyncError(
          formatUserFriendlyFirebaseError(
            error,
            'Could not update your upvote right now. Please try again.',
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
      const target = rawIssues.find((issue) => issue.id === id);
      if (!target) {
        return { ok: false, error: 'Issue not found.' };
      }

      if (
        nextStatus === IssueStatus.RESOLVED &&
        !options?.afterImageUrl &&
        !target.hasAfterPhoto
      ) {
        return {
          ok: false,
          error: 'An "after" photo is required before marking an issue as Resolved.',
        };
      }

      let activeUid: string;
      try {
        activeUid = await ensureAuthenticatedUid();
      } catch (err) {
        const msg = formatUserFriendlyFirebaseError(
          err,
          'Could not verify session before updating status.',
        );
        setSyncError(msg);
        return { ok: false, error: msg };
      }

      const now = new Date();
      const dateLabel = formatReadableDate(now);
      const timestamp = formatReadableTimestamp(now);

      const newEvent: TimelineEvent = {
        id: `ev-${id}-${Date.now()}`,
        status: nextStatus,
        label: nextStatus,
        timestamp,
        actor: options?.actor || 'Administrator',
        note:
          options?.note?.trim() ||
          (nextStatus === IssueStatus.IN_PROGRESS
            ? 'Issue assigned for inspection and repair.'
            : nextStatus === IssueStatus.RESOLVED
              ? 'Resolution verified with after photo.'
              : 'Status returned to pending review.'),
      };

      const batch = writeBatch(db);
      const issueRef = doc(db, 'issues', id);

      let compressedAfterPhoto = '';
      if (nextStatus === IssueStatus.RESOLVED && options?.afterImageUrl) {
        compressedAfterPhoto = await compressDataUrlForFirestore(options.afterImageUrl);
        if (compressedAfterPhoto.length > MAX_PHOTO_DOC_BYTES) {
          return {
            ok: false,
            error: 'Compressed after-photo is still too large (must be under 750 KB). Please try another image.',
          };
        }

        const afterPhotoRef = doc(db, 'issues', id, 'photos', 'after');
        const existingAfterSnap = await getDoc(afterPhotoRef);

        if (existingAfterSnap.exists()) {
          batch.update(afterPhotoRef, {
            dataUrl: compressedAfterPhoto,
            mimeType: detectMimeType(compressedAfterPhoto),
            byteSize: compressedAfterPhoto.length,
            uploadedByUid: activeUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(afterPhotoRef, {
            issueId: id,
            kind: 'after',
            dataUrl: compressedAfterPhoto,
            mimeType: detectMimeType(compressedAfterPhoto),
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
        const info = buildFirestoreErrorInfo(error, OperationType.UPDATE, `issues/${id}`);
        console.error('Firestore Error:', JSON.stringify(info));
        const friendly = formatUserFriendlyFirebaseError(
          error,
          'Could not update issue status in Firestore.',
        );
        setSyncError(friendly);
        return { ok: false, error: friendly };
      }
    },
    [rawIssues, ensureAuthenticatedUid],
  );

  const reopenIssue = useCallback(
    async (id: string, reason?: string) => {
      const target = rawIssues.find((issue) => issue.id === id);
      if (!target || target.status !== IssueStatus.RESOLVED) return;

      const now = new Date();
      const dateLabel = formatReadableDate(now);
      const timestamp = formatReadableTimestamp(now);
      const actor = userName || 'Citizen';

      const reopenEvent: TimelineEvent = {
        id: `ev-${id}-${Date.now()}`,
        status: IssueStatus.PENDING,
        label: 'Reopened',
        timestamp,
        actor,
        note:
          reason?.trim() ||
          'Citizen reopened this resolved issue for further inspection.',
      };

      const batch = writeBatch(db);
      const issueRef = doc(db, 'issues', id);
      batch.update(issueRef, {
        status: IssueStatus.PENDING,
        updatedDate: dateLabel,
        updatedAt: serverTimestamp(),
        reopenedCount: (target.reopenedCount ?? 0) + 1,
        timeline: [...target.timeline, reopenEvent].slice(-50),
      });

      try {
        await batch.commit();
      } catch (error) {
        const info = buildFirestoreErrorInfo(error, OperationType.UPDATE, `issues/${id}`);
        console.error('Firestore Error:', JSON.stringify(info));
        setSyncError(
          formatUserFriendlyFirebaseError(
            error,
            'Could not reopen this issue right now. Please try again.',
          ),
        );
      }
    },
    [rawIssues, userName],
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
    if (rawIssues.length === 0) return;

    const batch = writeBatch(db);
    for (const item of rawIssues) {
      batch.delete(doc(db, 'issues', item.id));
    }

    try {
      await batch.commit();
      photoCacheRef.current.clear();
      setSyncError(null);
    } catch (error) {
      const info = buildFirestoreErrorInfo(error, OperationType.DELETE, 'issues');
      console.error('Firestore Error:', JSON.stringify(info));
      setSyncError(
        'Deleting all issues requires an administrator UID listed in /admins/{uid} (or deleting documents from the Firebase Console).',
      );
    }
  }, [rawIssues]);

  const isLoading = !authReady || (Boolean(uid) && !issuesLoaded);

  return (
    <IssuesContext.Provider
      value={{
        issues,
        activeRole,
        userName,
        userId: uid,
        isLoading,
        isOffline,
        syncError,
        needsAnonymousAuthSetup,
        departmentMapping,
        municipalCorporation,
        setActiveRole,
        setUserName,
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
