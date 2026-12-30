import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Loader2, Mail, Play, RefreshCw, RotateCcw, Settings2, Trash2 } from 'lucide-react';
import { useIssues } from '../context/IssuesContext';
import { useUserLocation } from '../hooks/useUserLocation';
import {
  DEPARTMENT_RULE_LABELS,
  DepartmentRule,
  getAllKnownDepartments,
  MUNICIPAL_CORPORATIONS,
  MunicipalCorporation,
} from '../config/departments';
import { ADMIN_NAV_ITEMS } from '../data/navigation';
import {
  DistributionItem,
  Issue,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
} from '../types/civic';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { MetricCard } from '../components/issues/MetricCard';
import { DistributionChart } from '../components/issues/DistributionChart';
import { IssueMap } from '../components/issues/IssueMap';
import { ResolveIssueModal } from '../components/issues/ResolveIssueModal';
import { ComplaintDraftModal } from '../components/issues/ComplaintDraftModal';
import { Card } from '../components/ui/Card';
import { Button, ButtonLink } from '../components/ui/Button';
import { formatStatusLabel, SeverityIndicator, StatusBadge } from '../components/ui/Badges';
import { EmptyState, LoadingSkeleton } from '../components/ui/StateViews';

const STATUS_TABS = ['All', ...Object.values(IssueStatus)] as const;

const CATEGORY_COLORS: Record<IssueCategory, string> = {
  [IssueCategory.POTHOLE]: 'bg-[#0B1B3B]',
  [IssueCategory.GARBAGE]: 'bg-[#2563EB]',
  [IssueCategory.STREETLIGHT]: 'bg-[#0891B2]',
  [IssueCategory.DRAINAGE]: 'bg-[#3B82F6]',
  [IssueCategory.WATER_LEAK]: 'bg-[#0EA5E9]',
};

const SEVERITY_COLORS: Record<IssueSeverity, string> = {
  [IssueSeverity.LOW]: 'bg-[#64748B]',
  [IssueSeverity.MEDIUM]: 'bg-[#0891B2]',
  [IssueSeverity.HIGH]: 'bg-[#D97706]',
  [IssueSeverity.CRITICAL]: 'bg-[#DC2626]',
};

function safePercent(count: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((count / total) * 100);
}

export const AdminDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    issues,
    isLoading,
    userName,
    updateIssueStatus,
    updateIssueDepartment,
    clearAllIssues,
    departmentMapping,
    municipalCorporation,
    setMunicipalCorporation,
    updateDepartmentRule,
    resetDepartmentMapping,
  } = useIssues();
  const { center: mapCenter, status: locationStatus, retry: retryLocation } = useUserLocation();

  const [statusTab, setStatusTab] = useState<string>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [showRoutingConfig, setShowRoutingConfig] = useState(false);

  const [resolvingIssue, setResolvingIssue] = useState<Issue | null>(null);
  const [draftingIssue, setDraftingIssue] = useState<Issue | null>(null);
  const [updatingIssueId, setUpdatingIssueId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const departmentOptions = useMemo(() => {
    const names = new Set<string>(getAllKnownDepartments(departmentMapping));
    issues.forEach((issue) => {
      if (issue.department) names.add(issue.department);
    });
    return ['All', ...Array.from(names)];
  }, [issues, departmentMapping]);

  const metrics = useMemo(() => {
    const total = issues.length;
    const pending = issues.filter((i) => i.status === IssueStatus.PENDING).length;
    const inProgress = issues.filter((i) => i.status === IssueStatus.IN_PROGRESS).length;
    const resolved = issues.filter((i) => i.status === IssueStatus.RESOLVED).length;
    return { total, pending, inProgress, resolved };
  }, [issues]);

  const categoryDistribution = useMemo<DistributionItem[]>(() => {
    const total = issues.length;
    return Object.values(IssueCategory).map((category) => {
      const count = issues.filter((i) => i.category === category).length;
      return {
        label: category,
        count,
        percentage: safePercent(count, total),
        colorClass: CATEGORY_COLORS[category],
      };
    });
  }, [issues]);

  const severityDistribution = useMemo<DistributionItem[]>(() => {
    const total = issues.length;
    return Object.values(IssueSeverity).map((severity) => {
      const count = issues.filter((i) => i.severity === severity).length;
      return {
        label: severity,
        count,
        percentage: safePercent(count, total),
        colorClass: SEVERITY_COLORS[severity],
      };
    });
  }, [issues]);

  const tableRows = useMemo(() => {
    return issues.filter((issue) => {
      const matchesStatus = statusTab === 'All' || issue.status === statusTab;
      const matchesDepartment =
        departmentFilter === 'All' || issue.department === departmentFilter;
      return matchesStatus && matchesDepartment;
    });
  }, [issues, statusTab, departmentFilter]);

  const handleStatusChange = async (issue: Issue, nextStatus: IssueStatus) => {
    setAdminFeedback(null);
    if (updatingIssueId === issue.id || nextStatus === issue.status) return;

    if (nextStatus === IssueStatus.RESOLVED) {
      setResolvingIssue(issue);
      return;
    }

    setUpdatingIssueId(issue.id);
    try {
      const result = await updateIssueStatus(issue.id, nextStatus);
      if (result.ok) {
        const label =
          nextStatus === IssueStatus.IN_PROGRESS ? 'In Progress (Assigned)' : nextStatus;
        setAdminFeedback({ type: 'success', message: `${issue.id} updated to ${label}.` });
      } else if (result.error) {
        setAdminFeedback({ type: 'error', message: result.error });
      }
    } finally {
      setUpdatingIssueId(null);
    }
  };

  const handleConfirmResolution = async (afterImageUrl: string, note: string) => {
    if (!resolvingIssue) return { ok: false, error: 'No issue selected.' };
    const targetId = resolvingIssue.id;
    setUpdatingIssueId(targetId);
    try {
      const result = await updateIssueStatus(targetId, IssueStatus.RESOLVED, {
        afterImageUrl,
        note,
      });
      if (result.ok) {
        setAdminFeedback({
          type: 'success',
          message: `${targetId} marked Completed with evidence photo.`,
        });
        setResolvingIssue(null);
      }
      return result;
    } finally {
      setUpdatingIssueId(null);
    }
  };

  const handleDepartmentChange = async (issue: Issue, nextDepartment: string) => {
    setAdminFeedback(null);
    if (updatingIssueId === issue.id || nextDepartment === issue.department) return;
    setUpdatingIssueId(issue.id);
    try {
      const result = await updateIssueDepartment(issue.id, nextDepartment);
      if (result.ok) {
        setAdminFeedback({
          type: 'success',
          message: `${issue.id} reassigned to ${nextDepartment}.`,
        });
      } else if (result.error) {
        setAdminFeedback({ type: 'error', message: result.error });
      }
    } finally {
      setUpdatingIssueId(null);
    }
  };

  const handleClearAllConfirm = async () => {
    if (clearingAll) return;
    setClearingAll(true);
    setAdminFeedback(null);
    try {
      await clearAllIssues();
      setConfirmClearAll(false);
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <DashboardLayout
      portalLabel="Municipal Admin"
      breadcrumb="CivicLens / Admin Console"
      pageTitle="Operations Dashboard"
      navItems={ADMIN_NAV_ITEMS}
      userName={userName || 'Administrator'}
      userSubtitle="Admin Console"
      headerAction={
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowRoutingConfig((prev) => !prev)}
            className="flex-1 sm:flex-none"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Routing Rules
          </Button>
          {issues.length > 0 && !confirmClearAll && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmClearAll(true)}
              className="flex-1 sm:flex-none"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </Button>
          )}
          {issues.length > 0 && confirmClearAll && (
            <div className="flex items-center gap-1.5 flex-1 sm:flex-none">
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => void handleClearAllConfirm()}
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg text-xs font-medium text-red-700 border border-red-300 bg-red-50 hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {clearingAll ? 'Clearing...' : 'Confirm Clear All'}
              </button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={clearingAll}
                onClick={() => setConfirmClearAll(false)}
              >
                Cancel
              </Button>
            </div>
          )}
          <ButtonLink to="/citizen/explore" variant="secondary" size="sm" className="hidden sm:inline-flex">
            Public Feed
          </ButtonLink>
        </div>
      }
    >
      {adminFeedback && (
        <div
          role={adminFeedback.type === 'error' ? 'alert' : 'status'}
          className={`mb-6 rounded-lg border px-4 py-3 text-sm ${
            adminFeedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#0B1B3B]'
          }`}
        >
          {adminFeedback.message}
        </div>
      )}

      {/* Editable Category -> Department Routing Configuration */}
      {showRoutingConfig && (
        <Card padding="md" className="mb-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0B1B3B]">
                Department Routing Configuration
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize how newly reported categories are assigned to civic departments.
              </p>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={resetDepartmentMapping}>
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </Button>
          </div>

          <div className="max-w-sm">
            <label htmlFor="admin-default-corp" className="block text-xs font-medium text-slate-600 mb-1.5">
              Default Municipal Corporation / Board
            </label>
            <select
              id="admin-default-corp"
              value={municipalCorporation}
              onChange={(e) => setMunicipalCorporation(e.target.value as MunicipalCorporation)}
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              {MUNICIPAL_CORPORATIONS.map((corp) => (
                <option key={corp} value={corp}>
                  {corp}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            {Object.values(IssueCategory).map((category) => (
              <div key={category} className="space-y-1.5">
                <label
                  htmlFor={`route-${category}`}
                  className="block text-xs font-medium text-[#0B1B3B]"
                >
                  {category}
                </label>
                <select
                  id={`route-${category}`}
                  value={departmentMapping[category]}
                  onChange={(e) =>
                    updateDepartmentRule(category, e.target.value as DepartmentRule)
                  }
                  className="w-full h-11 sm:h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {(['HMWSSB', 'TGSPDCL', 'MUNICIPAL'] as DepartmentRule[]).map((rule) => (
                    <option key={rule} value={rule}>
                      {DEPARTMENT_RULE_LABELS[rule]}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 4 Summary Metric Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 mb-8" aria-label="Complaint summary statistics">
        <MetricCard
          label="Total Complaints"
          value={metrics.total}
          helper={metrics.total === 0 ? 'No complaints logged yet' : 'Live Cloud Firestore count'}
          accent="navy"
        />
        <MetricCard
          label="Pending Complaints"
          value={metrics.pending}
          helper={
            metrics.total === 0
              ? '—'
              : `${safePercent(metrics.pending, metrics.total)}% awaiting review`
          }
          accent="amber"
        />
        <MetricCard
          label="In Progress"
          value={metrics.inProgress}
          helper={
            metrics.total === 0
              ? '—'
              : `${safePercent(metrics.inProgress, metrics.total)}% assigned to crews`
          }
          accent="blue"
        />
        <MetricCard
          label="Completed"
          value={metrics.resolved}
          helper={
            metrics.total === 0
              ? '—'
              : `${safePercent(metrics.resolved, metrics.total)}% completed with photo`
          }
          accent="emerald"
        />
      </section>

      {/* Citywide OpenStreetMap status overview */}
      <section className="mb-8">
        <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0B1B3B]">
              Citywide Issue Map
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {locationStatus === 'granted'
                ? 'Centered on your current browser location'
                : locationStatus === 'denied'
                  ? 'Location permission denied — showing default area center.'
                  : 'Showing default area — allow browser location to center near you'}
            </p>
          </div>
          {locationStatus === 'denied' && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={retryLocation}
              className="w-full sm:w-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Location
            </Button>
          )}
        </div>
        <IssueMap
          issues={tableRows}
          center={mapCenter}
          heightClass="h-[260px] sm:h-[320px]"
          fitBounds={tableRows.length > 0}
          onIssueClick={(issueId) => navigate(`/issues/${issueId}`)}
          emptyMessage="No issues to display on the map yet. New submissions will appear automatically."
        />
      </section>

      {/* Distribution Visualizations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <DistributionChart
          title="Category Distribution"
          subtitle={
            metrics.total === 0
              ? 'Calculated live once complaints are submitted'
              : `Share of ${metrics.total} stored ${metrics.total === 1 ? 'complaint' : 'complaints'} by category`
          }
          items={categoryDistribution}
          emptyMessage="Submit a report to populate the category breakdown."
        />
        <DistributionChart
          title="Severity Distribution"
          subtitle={
            metrics.total === 0
              ? 'Triage priority breakdown across submitted reports'
              : `Priority share across ${metrics.total} ${metrics.total === 1 ? 'report' : 'reports'}`
          }
          items={severityDistribution}
          emptyMessage="Submit a report to populate the severity breakdown."
        />
      </section>

      {/* Recent Complaints Table (desktop) & Cards (mobile) */}
      <section>
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1B3B]">
                  Recent Complaints
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click <strong>Review &amp; Assign</strong> on pending reports to start work, then <strong>Mark as Completed</strong> with an evidence photo when finished.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                {STATUS_TABS.map((tab) => {
                  const active = statusTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusTab(tab)}
                      className={`min-h-[40px] sm:min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-[#0B1B3B] shadow-sm'
                          : 'text-slate-600 hover:text-[#0B1B3B]'
                      }`}
                    >
                      {tab === 'All' ? 'All' : formatStatusLabel(tab as IssueStatus)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Department Filter */}
            <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100">
              <span className="text-xs font-medium text-slate-500 mr-1.5 w-full sm:w-auto mb-0.5 sm:mb-0">
                Department:
              </span>
              {departmentOptions.map((dept) => {
                const active = departmentFilter === dept;
                return (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => setDepartmentFilter(dept)}
                    className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {dept}
                  </button>
                );
              })}
            </div>
          </div>

          {isLoading && issues.length === 0 ? (
            <div className="p-4 sm:p-6">
              <LoadingSkeleton rows={4} />
            </div>
          ) : issues.length === 0 ? (
            <div className="p-4 sm:p-6">
              <EmptyState
                title="No complaints logged yet"
                description="Incoming citizen reports will appear in this triage view with live status, department routing, and after-photo resolution controls."
                actionLabel="Report First Issue"
                onAction={() => navigate('/citizen/report')}
              />
            </div>
          ) : tableRows.length > 0 ? (
            <>
              {/* Mobile card layout */}
              <div className="md:hidden divide-y divide-slate-200">
                {tableRows.map((issue) => (
                  <article key={issue.id} className="p-4 space-y-3 bg-white">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <Link
                          to={`/issues/${issue.id}`}
                          className="font-mono text-xs font-semibold text-[#2563EB] hover:underline tabular-nums"
                        >
                          {issue.id}
                        </Link>
                        <Link
                          to={`/issues/${issue.id}`}
                          className="block font-display text-sm font-semibold text-[#0B1B3B] hover:text-[#2563EB] leading-snug mt-0.5 break-words"
                        >
                          {issue.title}
                        </Link>
                      </div>
                      <StatusBadge status={issue.status} />
                    </div>

                    <p className="text-xs text-slate-500 break-words">{issue.location}</p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-semibold text-[#0891B2]">{issue.department}</span>
                      <span className="text-slate-600">{issue.category}</span>
                      <SeverityIndicator severity={issue.severity} />
                      <span className="font-mono text-slate-500 tabular-nums">
                        {issue.upvotes} {issue.upvotes === 1 ? 'upvote' : 'upvotes'}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
                      {issue.status === IssueStatus.PENDING && (
                        <Button
                          type="button"
                          variant="primary"
                          size="md"
                          fullWidth
                          disabled={updatingIssueId === issue.id}
                          onClick={() => void handleStatusChange(issue, IssueStatus.IN_PROGRESS)}
                        >
                          {updatingIssueId === issue.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Play className="w-4 h-4" />
                          )}
                          Review &amp; Assign
                        </Button>
                      )}
                      {issue.status === IssueStatus.IN_PROGRESS && (
                        <button
                          type="button"
                          disabled={updatingIssueId === issue.id}
                          onClick={() => setResolvingIssue(issue)}
                          className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Mark as Completed
                        </button>
                      )}
                      <div>
                        <label
                          htmlFor={`mobile-dept-${issue.id}`}
                          className="block text-[11px] font-medium text-slate-500 mb-1"
                        >
                          Assigned Department
                        </label>
                        <select
                          id={`mobile-dept-${issue.id}`}
                          value={issue.department}
                          disabled={updatingIssueId === issue.id}
                          onChange={(e) => void handleDepartmentChange(issue, e.target.value)}
                          className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60"
                        >
                          {departmentOptions
                            .filter((d) => d !== 'All')
                            .map((dept) => (
                              <option key={dept} value={dept}>
                                {dept}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor={`mobile-status-${issue.id}`}
                          className="block text-[11px] font-medium text-slate-500 mb-1"
                        >
                          Change Status
                        </label>
                        <select
                          id={`mobile-status-${issue.id}`}
                          value={issue.status}
                          disabled={updatingIssueId === issue.id}
                          onChange={(e) =>
                            void handleStatusChange(issue, e.target.value as IssueStatus)
                          }
                          className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60"
                        >
                          <option value={IssueStatus.PENDING}>Pending</option>
                          <option value={IssueStatus.IN_PROGRESS}>In Progress (Assigned)</option>
                          <option value={IssueStatus.RESOLVED}>Completed (evidence photo)</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setDraftingIssue(issue)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-[#0B1B3B] cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
                          Draft Email
                        </button>
                        <Link
                          to={`/issues/${issue.id}`}
                          className="inline-flex items-center justify-center min-h-[44px] px-3 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] text-xs font-medium"
                        >
                          Open Details
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {/* Desktop table layout — keeps Action & Department visible without horizontal scroll */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-3 pl-6 pr-3">Issue</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Next Step</th>
                      <th className="py-3 px-3">Department</th>
                      <th className="py-3 pl-3 pr-6 text-right">More</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {tableRows.map((issue) => (
                      <tr key={issue.id} className="hover:bg-[#F8FAFC] transition-colors align-top">
                        <td className="py-3.5 pl-6 pr-3 min-w-[210px] max-w-[300px]">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] mb-0.5">
                            <Link
                              to={`/issues/${issue.id}`}
                              className="font-mono text-[#2563EB] hover:underline font-semibold tabular-nums"
                            >
                              {issue.id}
                            </Link>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600">{issue.category}</span>
                            <span className="text-slate-400">·</span>
                            <SeverityIndicator severity={issue.severity} />
                          </div>
                          <Link
                            to={`/issues/${issue.id}`}
                            className="font-medium text-[#0B1B3B] hover:text-[#2563EB] line-clamp-1 block"
                          >
                            {issue.title}
                          </Link>
                          <p className="text-xs text-slate-500 truncate">
                            {issue.location} · <span className="font-mono tabular-nums">{issue.upvotes} {issue.upvotes === 1 ? 'upvote' : 'upvotes'}</span>
                          </p>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <StatusBadge status={issue.status} />
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex flex-col gap-1.5 items-start">
                            {issue.status === IssueStatus.PENDING && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={updatingIssueId === issue.id}
                                onClick={() => void handleStatusChange(issue, IssueStatus.IN_PROGRESS)}
                                className="whitespace-nowrap"
                              >
                                {updatingIssueId === issue.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Play className="w-3.5 h-3.5" />
                                )}
                                Review &amp; Assign
                              </Button>
                            )}
                            {issue.status === IssueStatus.IN_PROGRESS && (
                              <button
                                type="button"
                                disabled={updatingIssueId === issue.id}
                                onClick={() => setResolvingIssue(issue)}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Mark as Completed
                              </button>
                            )}
                            <label htmlFor={`status-${issue.id}`} className="sr-only">
                              Change status for {issue.id}
                            </label>
                            <select
                              id={`status-${issue.id}`}
                              value={issue.status}
                              disabled={updatingIssueId === issue.id}
                              onChange={(e) =>
                                void handleStatusChange(issue, e.target.value as IssueStatus)
                              }
                              className="h-8 px-2 rounded-md border border-slate-300 bg-white text-[11px] font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60"
                            >
                              <option value={IssueStatus.PENDING}>Pending</option>
                              <option value={IssueStatus.IN_PROGRESS}>In Progress (Assigned)</option>
                              <option value={IssueStatus.RESOLVED}>Completed (evidence photo)</option>
                            </select>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <label htmlFor={`dept-${issue.id}`} className="sr-only">
                            Reassign department for {issue.id}
                          </label>
                          <select
                            id={`dept-${issue.id}`}
                            value={issue.department}
                            disabled={updatingIssueId === issue.id}
                            onChange={(e) => void handleDepartmentChange(issue, e.target.value)}
                            className="h-9 max-w-[190px] px-2.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-[#0891B2] focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60"
                          >
                            {departmentOptions
                              .filter((d) => d !== 'All')
                              .map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDraftingIssue(issue)}
                              className="inline-flex items-center gap-1 h-9 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-[#0B1B3B] cursor-pointer"
                            >
                              <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
                              Draft
                            </button>
                            <Link
                              to={`/issues/${issue.id}`}
                              className="inline-flex items-center h-9 px-2.5 rounded-md bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-medium text-[#1D4ED8]"
                            >
                              View
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="p-4 sm:p-6">
              <EmptyState
                title="No complaints match these filters"
                description="Reset the status or department filter to view all logged complaints."
                actionLabel="Reset Filters"
                onAction={() => {
                  setStatusTab('All');
                  setDepartmentFilter('All');
                }}
              />
            </div>
          )}
        </Card>
      </section>

      {resolvingIssue && (
        <ResolveIssueModal
          issue={resolvingIssue}
          onClose={() => setResolvingIssue(null)}
          onConfirm={handleConfirmResolution}
        />
      )}

      {draftingIssue && (
        <ComplaintDraftModal
          issue={draftingIssue}
          onClose={() => setDraftingIssue(null)}
        />
      )}
    </DashboardLayout>
  );
};
