import React from 'react';
import { IssueSeverity, IssueStatus } from '../../types/civic';

const statusStyles: Record<IssueStatus, { text: string; bg: string; marker: string }> = {
  [IssueStatus.PENDING]: {
    text: 'text-red-800',
    bg: 'bg-red-50',
    marker: 'bg-[#DC2626]',
  },
  [IssueStatus.IN_PROGRESS]: {
    text: 'text-amber-900',
    bg: 'bg-amber-50',
    marker: 'bg-[#EAB308]',
  },
  [IssueStatus.RESOLVED]: {
    text: 'text-emerald-800',
    bg: 'bg-emerald-50',
    marker: 'bg-[#16A34A]',
  },
};

export function formatStatusLabel(status: IssueStatus): string {
  return status === IssueStatus.RESOLVED ? 'Completed' : status;
}

export const StatusBadge: React.FC<{ status: IssueStatus }> = ({ status }) => {
  const style = statusStyles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap shrink-0 ${style.bg} ${style.text}`}
    >
      <span className={`w-1.5 h-1.5 rounded-[1px] ${style.marker}`} aria-hidden="true" />
      {formatStatusLabel(status)}
    </span>
  );
};

const severityStyles: Record<IssueSeverity, { text: string; bar: string }> = {
  [IssueSeverity.LOW]: { text: 'text-slate-600', bar: 'bg-slate-400' },
  [IssueSeverity.MEDIUM]: { text: 'text-[#0E7490]', bar: 'bg-[#0891B2]' },
  [IssueSeverity.HIGH]: { text: 'text-amber-700', bar: 'bg-amber-600' },
  [IssueSeverity.CRITICAL]: { text: 'text-red-700', bar: 'bg-red-600' },
};

export const SeverityIndicator: React.FC<{ severity: IssueSeverity }> = ({ severity }) => {
  const style = severityStyles[severity];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${style.text}`}>
      <span className={`w-1 h-3 rounded-[1px] ${style.bar}`} aria-hidden="true" />
      {severity} priority
    </span>
  );
};
