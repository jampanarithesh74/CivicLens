import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  Issue,
  IssueCategory,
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
  formatCoordinates,
  formatReadableDate,
  formatReadableTimestamp,
  getDistanceMeters,
} from '../utils/geo';

// Clean storage key so previously seeded issues are never loaded again.
const STORAGE_KEY = 'civiclens_issues_clean_v3';
const ROLE_STORAGE_KEY = 'civiclens_active_role_clean_v3';
const USER_NAME_STORAGE_KEY = 'civiclens_user_name_clean_v3';
const DEPT_MAP_STORAGE_KEY = 'civiclens_dept_map_v1';
const CORP_STORAGE_KEY = 'civiclens_municipality_v1';

export interface DuplicateMatch {
  issue: Issue;
  distanceMeters: number;
}

interface StatusUpdateOptions {
  afterImageUrl?: string;
  note?: string;
  actor?: string;
}

interface IssuesContextValue {
  issues: Issue[];
  activeRole: UserRole;
  userName: string;
  departmentMapping: CategoryDepartmentMap;
  municipalCorporation: MunicipalCorporation;
  setActiveRole: (role: UserRole) => void;
  setUserName: (name: string) => void;
  setMunicipalCorporation: (corp: MunicipalCorporation) => void;
  updateDepartmentRule: (category: IssueCategory, rule: DepartmentRule) => void;
  resetDepartmentMapping: () => void;
  storageError: string | null;
  clearStorageError: () => void;
  getIssueById: (id: string) => Issue | undefined;
  addIssue: (input: NewIssueInput) => Issue;
  toggleUpvote: (id: string) => void;
  updateIssueStatus: (
    id: string,
    nextStatus: IssueStatus,
    options?: StatusUpdateOptions,
  ) => { ok: boolean; error?: string };
  reopenIssue: (id: string, reason?: string) => void;
  findNearbyDuplicate: (
    category: IssueCategory,
    lat: number,
    lng: number,
    maxDistanceMeters?: number,
  ) => DuplicateMatch | null;
  clearAllIssues: () => void;
}

const IssuesContext = createContext<IssuesContextValue | undefined>(undefined);

function loadInitialIssues(): Issue[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Ensure any existing stored v3 issues receive a resolved department if missing
    return (parsed as Partial<Issue>[]).map((item) => ({
      ...(item as Issue),
      department:
        item.department ||
        (item.category
          ? resolveDepartment(item.category, DEFAULT_MUNICIPAL_CORPORATION)
          : DEFAULT_MUNICIPAL_CORPORATION),
    }));
  } catch {
    return [];
  }
}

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

export const IssuesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [issues, setIssues] = useState<Issue[]>(loadInitialIssues);
  const [activeRole, setActiveRoleState] = useState<UserRole>(loadInitialRole);
  const [userName, setUserNameState] = useState<string>(loadInitialUserName);
  const [departmentMapping, setDepartmentMapping] = useState<CategoryDepartmentMap>(loadInitialDeptMap);
  const [municipalCorporation, setMunicipalCorporationState] =
    useState<MunicipalCorporation>(loadInitialCorporation);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(issues));
      setStorageError(null);
    } catch {
      setStorageError(
        'Browser storage is full, so the latest photo could not be persisted across reloads. Try using a smaller image or clearing old issues.',
      );
    }
  }, [issues]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DEPT_MAP_STORAGE_KEY, JSON.stringify(departmentMapping));
    } catch {
      // Ignore storage failures
    }
  }, [departmentMapping]);

  const setActiveRole = useCallback((role: UserRole) => {
    setActiveRoleState(role);
    try {
      window.localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch {
      // Ignore storage failures
    }
  }, []);

  const setUserName = useCallback((name: string) => {
    const trimmed = name.trim();
    setUserNameState(trimmed);
    try {
      window.localStorage.setItem(USER_NAME_STORAGE_KEY, trimmed);
    } catch {
      // Ignore storage failures
    }
  }, []);

  const setMunicipalCorporation = useCallback((corp: MunicipalCorporation) => {
    setMunicipalCorporationState(corp);
    try {
      window.localStorage.setItem(CORP_STORAGE_KEY, corp);
    } catch {
      // Ignore storage failures
    }
  }, []);

  const updateDepartmentRule = useCallback((category: IssueCategory, rule: DepartmentRule) => {
    setDepartmentMapping((prev) => ({ ...prev, [category]: rule }));
  }, []);

  const resetDepartmentMapping = useCallback(() => {
    setDepartmentMapping(DEFAULT_DEPARTMENT_MAPPING);
  }, []);

  const clearStorageError = useCallback(() => {
    setStorageError(null);
  }, []);

  const getIssueById = useCallback(
    (id: string) => issues.find((issue) => issue.id.toLowerCase() === id.toLowerCase()),
    [issues],
  );

  const addIssue = useCallback(
    (input: NewIssueInput): Issue => {
      const now = new Date();
      const numericSuffix = Math.floor(1000 + Math.random() * 8999);
      const id = `CL-${numericSuffix}`;
      const dateLabel = formatReadableDate(now);
      const timestamp = input.capturedAt || formatReadableTimestamp(now);
      const reporter = input.reportedBy?.trim() || userName || 'Citizen';
      const department =
        input.department?.trim() ||
        resolveDepartment(input.category, municipalCorporation, departmentMapping);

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

      const newIssue: Issue = {
        id,
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category,
        department,
        status: IssueStatus.PENDING,
        severity: input.severity,
        severityReason: input.severityReason?.trim() || undefined,
        aiAnalyzed: Boolean(input.aiAnalyzed),
        captureSource: input.captureSource ?? 'gallery',
        capturedAt: timestamp,
        gpsAccuracyMeters: input.gpsAccuracyMeters,
        locationVerified: Boolean(input.locationVerified),
        location: input.location.trim(),
        district: input.district,
        lat: input.lat,
        lng: input.lng,
        coordinates: formatCoordinates(input.lat, input.lng),
        reportedBy: reporter,
        reportedDate: dateLabel,
        updatedDate: dateLabel,
        upvotes: 1,
        upvotedByMe: true,
        imageUrl: input.imageUrl || CATEGORY_IMAGES[input.category],
        isMine: true,
        timeline: [initialEvent],
      };

      setIssues((prev) => [newIssue, ...prev]);
      return newIssue;
    },
    [userName, municipalCorporation, departmentMapping],
  );

  const toggleUpvote = useCallback((id: string) => {
    setIssues((prev) =>
      prev.map((issue) => {
        if (issue.id !== id) return issue;
        const currentlyUpvoted = Boolean(issue.upvotedByMe);
        return {
          ...issue,
          upvotedByMe: !currentlyUpvoted,
          upvotes: Math.max(0, issue.upvotes + (currentlyUpvoted ? -1 : 1)),
        };
      }),
    );
  }, []);

  const updateIssueStatus = useCallback(
    (
      id: string,
      nextStatus: IssueStatus,
      options?: StatusUpdateOptions,
    ): { ok: boolean; error?: string } => {
      const target = issues.find((issue) => issue.id === id);
      if (!target) {
        return { ok: false, error: 'Issue not found.' };
      }

      if (
        nextStatus === IssueStatus.RESOLVED &&
        !options?.afterImageUrl &&
        !target.afterImageUrl
      ) {
        return {
          ok: false,
          error: 'An "after" photo is required before marking an issue as Resolved.',
        };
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

      setIssues((prev) =>
        prev.map((issue) => {
          if (issue.id !== id) return issue;
          return {
            ...issue,
            status: nextStatus,
            updatedDate: dateLabel,
            afterImageUrl:
              nextStatus === IssueStatus.RESOLVED
                ? options?.afterImageUrl || issue.afterImageUrl
                : issue.afterImageUrl,
            resolutionNote:
              nextStatus === IssueStatus.RESOLVED
                ? options?.note?.trim() || issue.resolutionNote
                : issue.resolutionNote,
            timeline: [...issue.timeline, newEvent],
          };
        }),
      );

      return { ok: true };
    },
    [issues],
  );

  const reopenIssue = useCallback(
    (id: string, reason?: string) => {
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

      setIssues((prev) =>
        prev.map((issue) => {
          if (issue.id !== id) return issue;
          return {
            ...issue,
            status: IssueStatus.PENDING,
            updatedDate: dateLabel,
            reopenedCount: (issue.reopenedCount ?? 0) + 1,
            timeline: [...issue.timeline, reopenEvent],
          };
        }),
      );
    },
    [userName],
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

  const clearAllIssues = useCallback(() => {
    setIssues([]);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      setStorageError(null);
    } catch {
      // Ignore
    }
  }, []);

  return (
    <IssuesContext.Provider
      value={{
        issues,
        activeRole,
        userName,
        departmentMapping,
        municipalCorporation,
        setActiveRole,
        setUserName,
        setMunicipalCorporation,
        updateDepartmentRule,
        resetDepartmentMapping,
        storageError,
        clearStorageError,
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
