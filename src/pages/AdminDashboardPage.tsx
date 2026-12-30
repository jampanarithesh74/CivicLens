import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, RotateCcw, Settings2, Trash2 } from 'lucide-react';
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
import { SeverityIndicator, StatusBadge } from '../components/ui/Badges';
import { EmptyState } from '../components/ui/StateViews';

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
    updateIssueStatus,
    clearAllIssues,
    departmentMapping,
    municipalCorporation,
    setMunicipalCorporation,
    updateDepartmentRule,
    resetDepartmentMapping,
  } = useIssues();
  const { center: mapCenter, status: locationStatus } = useUserLocation();

  const [statusTab, setStatusTab] = useState<string>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [showRoutingConfig, setShowRoutingConfig] = useState(false);

  const [resolvingIssue, setResolvingIssue] = useState<Issue | null>(null);
  const [draftingIssue, setDraftingIssue] = useState<Issue | null>(null);
  const [adminFeedback, setAdminFeedback] = useState<string>('');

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

  const handleStatusChange = (issue: Issue, nextStatus: IssueStatus) => {
    setAdminFeedback('');
    if (nextStatus === issue.status) return;

    if (nextStatus === IssueStatus.RESOLVED) {
      setResolvingIssue(issue);
      return;
    }

    const result = updateIssueStatus(issue.id, nextStatus);
    if (result.ok) {
      setAdminFeedback(`${issue.id} updated to ${nextStatus}.`);
    }
  };

  const handleConfirmResolution = (afterImageUrl: string, note: string) => {
    if (!resolvingIssue) return;
    const result = updateIssueStatus(resolvingIssue.id, IssueStatus.RESOLVED, {
      afterImageUrl,
      note,
    });
    if (result.ok) {
      setAdminFeedback(`${resolvingIssue.id} marked Resolved with after photo.`);
      setResolvingIssue(null);
    }
  };

  return (
    <DashboardLayout
      portalLabel="Municipal Admin"
      breadcrumb="CivicLens / Admin Console"
      pageTitle="Operations Dashboard"
      navItems={ADMIN_NAV_ITEMS}
      userName="Administrator"
      userSubtitle="Admin Console"
      headerAction={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowRoutingConfig((prev) => !prev)}
          >
            <Settings2 className="w-3.5 h-3.5" />
            Routing Rules
          </Button>
          {issues.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                clearAllIssues();
                setAdminFeedback('All stored issues have been cleared.');
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </Button>
          )}
          <ButtonLink to="/citizen/explore" variant="secondary" size="sm">
            Public Feed
          </ButtonLink>
        </div>
      }
    >
      {adminFeedback && (
        <div
          role="status"
          className="mb-6 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-sm text-[#0B1B3B]"
        >
          {adminFeedback}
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
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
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
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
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
          helper={metrics.total === 0 ? 'No complaints logged yet' : 'Live local store count'}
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
          label="Resolved"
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
        <div className="mb-3">
          <h2 className="font-display text-base font-semibold text-[#0B1B3B]">
            Citywide Issue Map
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {locationStatus === 'granted'
              ? 'Centered on your current browser location'
              : 'Showing default area — allow browser location to center near you'}
          </p>
        </div>
        <IssueMap
          issues={tableRows}
          center={mapCenter}
          heightClass="h-[320px]"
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

      {/* Recent Complaints Table */}
      <section>
        <Card padding="none" className="overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1B3B]">
                  Recent Complaints
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Filter by status or department. Choosing Resolved requires uploading an after photo.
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
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-[#0B1B3B] shadow-sm'
                          : 'text-slate-600 hover:text-[#0B1B3B]'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Department Filter */}
            <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100">
              <span className="text-xs font-medium text-slate-500 mr-2">Department:</span>
              {departmentOptions.map((dept) => {
                const active = departmentFilter === dept;
                return (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => setDepartmentFilter(dept)}
                    className={`h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

          {issues.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No complaints logged yet"
                description="Incoming citizen reports will appear in this triage table with live status, department routing, and after-photo resolution controls."
                actionLabel="Report First Issue"
                onAction={() => navigate('/citizen/report')}
              />
            </div>
          ) : tableRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1040px]">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">ID</th>
                    <th className="py-3 px-4">Issue</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Severity</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Update Status</th>
                    <th className="py-3 px-4">Complaint</th>
                    <th className="py-3 px-6 text-right">Upvotes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {tableRows.map((issue) => (
                    <tr key={issue.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-6 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        <Link
                          to={`/issues/${issue.id}`}
                          className="text-[#2563EB] hover:underline font-medium"
                        >
                          {issue.id}
                        </Link>
                      </td>
                      <td className="py-3.5 px-4 max-w-[230px]">
                        <Link
                          to={`/issues/${issue.id}`}
                          className="font-medium text-[#0B1B3B] hover:text-[#2563EB] truncate block"
                        >
                          {issue.title}
                        </Link>
                        <p className="text-xs text-slate-500 truncate">{issue.location}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-[#0891B2] whitespace-nowrap">
                        {issue.department}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {issue.category}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <SeverityIndicator severity={issue.severity} />
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge status={issue.status} />
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <label htmlFor={`status-${issue.id}`} className="sr-only">
                          Update status for {issue.id}
                        </label>
                        <select
                          id={`status-${issue.id}`}
                          value={issue.status}
                          onChange={(e) =>
                            handleStatusChange(issue, e.target.value as IssueStatus)
                          }
                          className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        >
                          <option value={IssueStatus.PENDING}>Pending</option>
                          <option value={IssueStatus.IN_PROGRESS}>In Progress</option>
                          <option value={IssueStatus.RESOLVED}>Resolved (after photo)</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDraftingIssue(issue)}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-[#0B1B3B] cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
                          Draft
                        </button>
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {issue.upvotes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6">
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
