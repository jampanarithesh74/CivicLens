export enum IssueCategory {
  POTHOLE = 'Pothole',
  GARBAGE = 'Garbage Overflow',
  STREETLIGHT = 'Damaged Streetlight',
  DRAINAGE = 'Drainage Issue',
  WATER_LEAK = 'Water Leakage',
}

export enum IssueStatus {
  PENDING = 'Pending',
  IN_PROGRESS = 'In Progress',
  RESOLVED = 'Resolved',
}

export enum IssueSeverity {
  LOW = 'Low',
  MEDIUM = 'Medium',
  HIGH = 'High',
  CRITICAL = 'Critical',
}

export enum UserRole {
  CITIZEN = 'citizen',
  ADMIN = 'admin',
}

export interface UserProfile {
  uid: string;
  fullName: string;
  phone: string;
  email: string;
}

export interface TimelineEvent {
  id: string;
  status: IssueStatus;
  label: string;
  timestamp: string;
  actor: string;
  note?: string;
}

export type CaptureSource = 'camera' | 'gallery';

export interface Issue {
  id: string;
  title: string;
  description: string;
  category: IssueCategory;
  department: string;
  status: IssueStatus;
  severity: IssueSeverity;
  location: string;
  district: string;
  lat: number;
  lng: number;
  coordinates: string;
  reportedBy: string;
  reportedByUid?: string;
  reportedDate: string;
  updatedDate: string;
  createdAtMs?: number;
  upvotes: number;
  upvotedByMe?: boolean;
  imageUrl: string;
  afterImageUrl?: string;
  hasBeforePhoto?: boolean;
  hasAfterPhoto?: boolean;
  severityReason?: string;
  aiAnalyzed?: boolean;
  captureSource?: CaptureSource;
  capturedAt?: string;
  gpsAccuracyMeters?: number;
  locationVerified?: boolean;
  resolutionNote?: string;
  distanceKm?: number;
  isMine?: boolean;
  reopenedCount?: number;
  timeline: TimelineEvent[];
}

// Backwards-compatible alias for Stage 1 imports
export type CivicIssue = Issue;

export interface NewIssueInput {
  title: string;
  description: string;
  category: IssueCategory;
  department?: string;
  severity: IssueSeverity;
  severityReason?: string;
  aiAnalyzed?: boolean;
  captureSource?: CaptureSource;
  capturedAt?: string;
  gpsAccuracyMeters?: number;
  locationVerified?: boolean;
  location: string;
  district: string;
  lat: number;
  lng: number;
  imageUrl: string;
  reportedBy?: string;
}

export interface CategoryMeta {
  category: IssueCategory;
  shortLabel: string;
  description: string;
  department: string;
  imageUrl: string;
}

export interface DistributionItem {
  label: string;
  count: number;
  percentage: number;
  colorClass: string;
}
