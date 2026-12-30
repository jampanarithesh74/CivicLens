import { IssueCategory } from '../types/civic';

export const MUNICIPAL_CORPORATIONS = [
  'GHMC',
  'Secunderabad Cantonment Board',
  'Cyberabad',
  'Malkajgiri',
] as const;

export type MunicipalCorporation = (typeof MUNICIPAL_CORPORATIONS)[number];

export type DepartmentRule = 'HMWSSB' | 'TGSPDCL' | 'MUNICIPAL';

export type CategoryDepartmentMap = Record<IssueCategory, DepartmentRule>;

export const DEPARTMENT_RULE_LABELS: Record<DepartmentRule, string> = {
  HMWSSB: 'HMWSSB (Water & Sewage)',
  TGSPDCL: 'TGSPDCL (Power Lines & Poles)',
  MUNICIPAL: 'Selected Municipal Corporation',
};

// Editable default mapping per Stage 4 rules:
// - Water and sewage -> HMWSSB
// - Power lines and poles -> TGSPDCL
// - Other civic issues -> Selected municipal corporation
export const DEFAULT_DEPARTMENT_MAPPING: CategoryDepartmentMap = {
  [IssueCategory.WATER_LEAK]: 'HMWSSB',
  [IssueCategory.DRAINAGE]: 'HMWSSB',
  [IssueCategory.STREETLIGHT]: 'TGSPDCL',
  [IssueCategory.POTHOLE]: 'MUNICIPAL',
  [IssueCategory.GARBAGE]: 'MUNICIPAL',
};

export const DEFAULT_MUNICIPAL_CORPORATION: MunicipalCorporation = 'GHMC';

export function resolveDepartment(
  category: IssueCategory,
  corporation: MunicipalCorporation,
  mapping: CategoryDepartmentMap = DEFAULT_DEPARTMENT_MAPPING,
): string {
  const rule = mapping[category] ?? 'MUNICIPAL';
  if (rule === 'HMWSSB') return 'HMWSSB';
  if (rule === 'TGSPDCL') return 'TGSPDCL';
  return corporation;
}

export function getAllKnownDepartments(mapping: CategoryDepartmentMap): string[] {
  const values = new Set<string>();
  Object.values(mapping).forEach((rule) => {
    if (rule === 'HMWSSB' || rule === 'TGSPDCL') values.add(rule);
  });
  MUNICIPAL_CORPORATIONS.forEach((corp) => values.add(corp));
  return Array.from(values);
}
