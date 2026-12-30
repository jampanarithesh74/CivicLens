import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw, Search } from 'lucide-react';
import { useIssues } from '../context/IssuesContext';
import { useUserLocation } from '../hooks/useUserLocation';
import { CITIZEN_NAV_ITEMS } from '../data/navigation';
import { IssueCategory, IssueSeverity, IssueStatus } from '../types/civic';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Button, ButtonLink } from '../components/ui/Button';
import { IssueCard } from '../components/issues/IssueCard';
import { IssueMap } from '../components/issues/IssueMap';
import { EmptyState, LoadingSkeleton } from '../components/ui/StateViews';
import { formatStatusLabel } from '../components/ui/Badges';

const ALL = 'All';

export const ExploreIssuesPage: React.FC = () => {
  const navigate = useNavigate();
  const { issues, isLoading, authReady, userId, syncError, continueAsGuest, toggleUpvote, userName } =
    useIssues();
  const { center: mapCenter, status: locationStatus, retry: retryLocation } = useUserLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || ALL;

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategory);
  const [severityFilter, setSeverityFilter] = useState<string>(ALL);
  const [statusFilter, setStatusFilter] = useState<string>(ALL);

  const handleCategorySelect = (value: string) => {
    setCategoryFilter(value);
    if (value === ALL) {
      searchParams.delete('category');
    } else {
      searchParams.set('category', value);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const filteredIssues = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return issues.filter((issue) => {
      const matchesCategory =
        categoryFilter === ALL || issue.category === categoryFilter;
      const matchesSeverity =
        severityFilter === ALL || issue.severity === severityFilter;
      const matchesStatus =
        statusFilter === ALL || issue.status === statusFilter;
      const matchesQuery =
        !normalized ||
        issue.title.toLowerCase().includes(normalized) ||
        issue.description.toLowerCase().includes(normalized) ||
        issue.location.toLowerCase().includes(normalized) ||
        issue.id.toLowerCase().includes(normalized);
      return matchesCategory && matchesSeverity && matchesStatus && matchesQuery;
    });
  }, [issues, query, categoryFilter, severityFilter, statusFilter]);

  const resetFilters = () => {
    setQuery('');
    handleCategorySelect(ALL);
    setSeverityFilter(ALL);
    setStatusFilter(ALL);
  };

  return (
    <DashboardLayout
      portalLabel="Citizen Portal"
      breadcrumb="CivicLens / Explore Issues"
      pageTitle="Explore Community Issues"
      navItems={CITIZEN_NAV_ITEMS}
      userName={userName || 'Citizen'}
      userSubtitle="Citizen Profile"
      headerAction={
        <ButtonLink to="/citizen/report" variant="primary" size="md" className="w-full sm:w-auto">
          <Plus className="w-4 h-4" />
          Report Issue
        </ButtonLink>
      }
    >
      {authReady && !userId && (
        <div className="mb-6 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#0B1B3B]">
            Sign in or continue as a guest citizen to browse and upvote live community reports.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <Button type="button" variant="primary" size="sm" onClick={() => void continueAsGuest()}>
              Continue as Guest
            </Button>
            <ButtonLink to="/login" variant="secondary" size="sm">
              Sign In
            </ButtonLink>
          </div>
        </div>
      )}

      {/* Interactive OpenStreetMap overview */}
      <section className="mb-6">
        <div className="mb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {locationStatus === 'granted'
              ? 'Map centered on your current location'
              : locationStatus === 'denied'
                ? 'Location permission denied — showing default area center.'
                : 'Map using default area center (allow browser location to center near you)'}
          </span>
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
          issues={filteredIssues}
          center={mapCenter}
          heightClass="h-[260px] sm:h-[360px]"
          fitBounds={filteredIssues.length > 0}
          onIssueClick={(issueId) => navigate(`/issues/${issueId}`)}
          emptyMessage={
            issues.length === 0
              ? 'No issues reported yet. New submissions will appear as pins on this map.'
              : 'No issues match your current search or filter criteria.'
          }
        />
      </section>

      {/* Search & filter controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 mb-7 space-y-4">
        <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
          <div className="relative flex-1 max-w-xl">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.8}
            />
            <label htmlFor="explore-search" className="sr-only">
              Search civic issues
            </label>
            <input
              id="explore-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by street, issue ID, or keyword..."
              className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-300 text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <p className="text-xs text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
            Showing <strong className="font-semibold text-[#0B1B3B]">{filteredIssues.length}</strong> of{' '}
            {issues.length} {issues.length === 1 ? 'issue' : 'issues'}
          </p>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1.5 w-full sm:w-auto mb-0.5 sm:mb-0">
              Status:
            </span>
            {[ALL, ...Object.values(IssueStatus)].map((st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0B1B3B] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {st === ALL ? ALL : formatStatusLabel(st as IssueStatus)}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1.5 w-full sm:w-auto mb-0.5 sm:mb-0">
              Category:
            </span>
            {[ALL, ...Object.values(IssueCategory)].map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategorySelect(cat)}
                  className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0B1B3B] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1.5 w-full sm:w-auto mb-0.5 sm:mb-0">
              Severity:
            </span>
            {[ALL, ...Object.values(IssueSeverity)].map((sev) => {
              const active = severityFilter === sev;
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sev}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Results grid or contextual empty state */}
      {isLoading && issues.length === 0 ? (
        <LoadingSkeleton rows={6} />
      ) : !userId && authReady ? (
        <EmptyState
          title="Sign in to view community reports"
          description="Continue as a guest citizen or sign in with your account to load live reports from Cloud Firestore."
          actionLabel="Continue as Guest"
          onAction={() => void continueAsGuest()}
        />
      ) : syncError && issues.length === 0 ? (
        <EmptyState
          title="Unable to load live reports"
          description="Check the error banner above and tap Retry once Cloud Firestore is reachable."
        />
      ) : issues.length === 0 ? (
        <EmptyState
          title="No issues reported yet"
          description="Submit your first civic issue report to see it on the map and in the community feed."
          actionLabel="Report First Issue"
          onAction={() => navigate('/citizen/report')}
        />
      ) : filteredIssues.length > 0 ? (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredIssues.map((issue) => (
            <IssueCard
              key={issue.id}
              issue={issue}
              onToggleUpvote={toggleUpvote}
            />
          ))}
        </section>
      ) : (
        <EmptyState
          title="No matching issues found"
          description="Try broadening your search keywords or clearing the status, category, and severity filters."
          actionLabel="Reset Filters"
          onAction={resetFilters}
        />
      )}
    </DashboardLayout>
  );
};
