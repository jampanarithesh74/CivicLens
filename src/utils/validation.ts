import { IssueCategory } from '../types/civic';

export const FIELD_LIMITS = {
  titleMin: 5,
  titleMax: 120,
  descriptionMin: 15,
  descriptionMax: 1500,
  severityReasonMax: 300,
  locationMin: 1,
  locationMax: 250,
  districtMax: 120,
} as const;

export interface ReportFormValues {
  category: IssueCategory | '';
  title: string;
  description: string;
  severityReason: string;
  location: string;
  district: string;
  lat: number;
  lng: number;
}

export interface ReportFormErrors {
  title?: string;
  category?: string;
  description?: string;
  severityReason?: string;
  location?: string;
  district?: string;
  image?: string;
}

/**
 * Validates report form inputs against the same length and coordinate limits enforced by firestore.rules.
 */
export function validateReportForm(values: ReportFormValues): ReportFormErrors {
  const next: ReportFormErrors = {};
  const trimmedTitle = values.title.trim();
  const trimmedDesc = values.description.trim();
  const trimmedReason = values.severityReason.trim();
  const trimmedAddress = values.location.trim();
  const trimmedDistrict = values.district.trim();

  if (!values.category) {
    next.category = 'Select an issue category.';
  }
  if (!trimmedTitle || trimmedTitle.length < FIELD_LIMITS.titleMin) {
    next.title = `Enter a short summary title (at least ${FIELD_LIMITS.titleMin} characters).`;
  } else if (trimmedTitle.length > FIELD_LIMITS.titleMax) {
    next.title = `Title must be ${FIELD_LIMITS.titleMax} characters or fewer.`;
  }
  if (!trimmedDesc || trimmedDesc.length < FIELD_LIMITS.descriptionMin) {
    next.description = `Describe the issue in at least ${FIELD_LIMITS.descriptionMin} characters.`;
  } else if (trimmedDesc.length > FIELD_LIMITS.descriptionMax) {
    next.description = `Description must be ${FIELD_LIMITS.descriptionMax} characters or fewer.`;
  }
  if (trimmedReason.length > FIELD_LIMITS.severityReasonMax) {
    next.severityReason = `Severity reason must be ${FIELD_LIMITS.severityReasonMax} characters or fewer.`;
  }
  if (!trimmedAddress) {
    next.location = 'Provide a street address or intersection.';
  } else if (trimmedAddress.length > FIELD_LIMITS.locationMax) {
    next.location = `Street address must be ${FIELD_LIMITS.locationMax} characters or fewer.`;
  }
  if (trimmedDistrict.length > FIELD_LIMITS.districtMax) {
    next.district = `Ward / District must be ${FIELD_LIMITS.districtMax} characters or fewer.`;
  }
  if (
    !Number.isFinite(values.lat) ||
    values.lat < -90 ||
    values.lat > 90 ||
    !Number.isFinite(values.lng) ||
    values.lng < -180 ||
    values.lng > 180
  ) {
    next.location = 'Selected map coordinates are invalid. Click on the map to pick a valid location.';
  }

  return next;
}
