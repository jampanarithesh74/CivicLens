import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEPARTMENT_MAPPING,
  getAllKnownDepartments,
  resolveDepartment,
} from '../config/departments';
import { IssueCategory, IssueStatus } from '../types/civic';
import { findClosestDuplicateIssue, getDistanceMeters } from '../utils/geo';
import { FIELD_LIMITS, validateReportForm } from '../utils/validation';

describe('department assignment', () => {
  it('routes water and drainage issues to HMWSSB by default', () => {
    expect(resolveDepartment(IssueCategory.WATER_LEAK, 'GHMC')).toBe('HMWSSB');
    expect(resolveDepartment(IssueCategory.DRAINAGE, 'Cyberabad')).toBe('HMWSSB');
  });

  it('routes streetlight issues to TGSPDCL by default', () => {
    expect(resolveDepartment(IssueCategory.STREETLIGHT, 'GHMC')).toBe('TGSPDCL');
  });

  it('routes potholes and garbage to the selected municipal corporation', () => {
    expect(resolveDepartment(IssueCategory.POTHOLE, 'Secunderabad Cantonment Board')).toBe(
      'Secunderabad Cantonment Board',
    );
    expect(resolveDepartment(IssueCategory.GARBAGE, 'Malkajgiri')).toBe('Malkajgiri');
  });

  it('respects custom routing overrides', () => {
    const custom = { ...DEFAULT_DEPARTMENT_MAPPING, [IssueCategory.POTHOLE]: 'HMWSSB' as const };
    expect(resolveDepartment(IssueCategory.POTHOLE, 'GHMC', custom)).toBe('HMWSSB');
  });

  it('returns unique department names from getAllKnownDepartments', () => {
    const list = getAllKnownDepartments(DEFAULT_DEPARTMENT_MAPPING);
    expect(list).toContain('HMWSSB');
    expect(list).toContain('TGSPDCL');
    expect(list).toContain('GHMC');
    expect(new Set(list).size).toBe(list.length);
  });
});

describe('50 m duplicate detection', () => {
  const baseLat = 17.385;
  const baseLng = 78.4867;
  // ~0.00025 deg latitude ≈ 28 m; ~0.0009 deg latitude ≈ 100 m
  const candidates = [
    { id: 'far', category: IssueCategory.POTHOLE, status: IssueStatus.PENDING, lat: baseLat + 0.0009, lng: baseLng },
    { id: 'resolved', category: IssueCategory.POTHOLE, status: IssueStatus.RESOLVED, lat: baseLat, lng: baseLng },
    { id: 'other-cat', category: IssueCategory.GARBAGE, status: IssueStatus.PENDING, lat: baseLat, lng: baseLng },
    { id: 'near-28m', category: IssueCategory.POTHOLE, status: IssueStatus.PENDING, lat: baseLat + 0.00025, lng: baseLng },
    { id: 'near-11m', category: IssueCategory.POTHOLE, status: IssueStatus.IN_PROGRESS, lat: baseLat + 0.0001, lng: baseLng },
  ];

  it('computes Haversine distance accurately', () => {
    expect(getDistanceMeters(baseLat, baseLng, baseLat, baseLng)).toBe(0);
    expect(getDistanceMeters(baseLat, baseLng, baseLat + 0.00025, baseLng)).toBeLessThanOrEqual(50);
    expect(getDistanceMeters(baseLat, baseLng, baseLat + 0.0009, baseLng)).toBeGreaterThan(50);
  });

  it('returns the closest open matching issue within 50 m', () => {
    const match = findClosestDuplicateIssue(candidates, IssueCategory.POTHOLE, baseLat, baseLng, 50);
    expect(match).not.toBeNull();
    expect(match?.issue.id).toBe('near-11m');
    expect(match?.distanceMeters).toBeLessThanOrEqual(50);
  });

  it('ignores resolved issues, different categories, and issues beyond 50 m', () => {
    expect(findClosestDuplicateIssue(candidates, IssueCategory.WATER_LEAK, baseLat, baseLng, 50)).toBeNull();
    const onlyFarOrResolved = candidates.filter((c) => c.id === 'far' || c.id === 'resolved');
    expect(findClosestDuplicateIssue(onlyFarOrResolved, IssueCategory.POTHOLE, baseLat, baseLng, 50)).toBeNull();
  });
});

describe('report form validation', () => {
  const validValues = {
    category: IssueCategory.POTHOLE as const,
    title: 'Deep pothole near bus stop',
    description: 'Large pothole causing vehicles to swerve sharply during morning traffic.',
    severityReason: 'High risk to two-wheelers on a busy lane.',
    location: 'MG Road near Metro Gate 2',
    district: 'Central District',
    lat: 17.385,
    lng: 78.4867,
  };

  it('accepts valid report inputs with no errors', () => {
    expect(validateReportForm(validValues)).toEqual({});
  });

  it('flags missing category, short title, short description, and empty address', () => {
    const errs = validateReportForm({
      ...validValues,
      category: '',
      title: 'Hi',
      description: 'Too short',
      location: '   ',
    });
    expect(errs.category).toBeTruthy();
    expect(errs.title).toBeTruthy();
    expect(errs.description).toBeTruthy();
    expect(errs.location).toBeTruthy();
  });

  it('enforces maximum length limits aligned with firestore.rules', () => {
    const errs = validateReportForm({
      ...validValues,
      title: 'a'.repeat(FIELD_LIMITS.titleMax + 1),
      description: 'b'.repeat(FIELD_LIMITS.descriptionMax + 1),
      severityReason: 'c'.repeat(FIELD_LIMITS.severityReasonMax + 1),
      location: 'd'.repeat(FIELD_LIMITS.locationMax + 1),
      district: 'e'.repeat(FIELD_LIMITS.districtMax + 1),
    });
    expect(errs.title).toBeTruthy();
    expect(errs.description).toBeTruthy();
    expect(errs.severityReason).toBeTruthy();
    expect(errs.location).toBeTruthy();
    expect(errs.district).toBeTruthy();
  });

  it('rejects out-of-range coordinates', () => {
    expect(validateReportForm({ ...validValues, lat: 95 }).location).toBeTruthy();
    expect(validateReportForm({ ...validValues, lng: -190 }).location).toBeTruthy();
    expect(validateReportForm({ ...validValues, lat: Number.NaN }).location).toBeTruthy();
  });
});
