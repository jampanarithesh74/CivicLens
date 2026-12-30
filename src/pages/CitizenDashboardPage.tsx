import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Plus, RefreshCw } from 'lucide-react';
import { useIssues } from '../context/IssuesContext';
import { useUserLocation } from '../hooks/useUserLocation';
import { CITIZEN_NAV_ITEMS } from '../data/navigation';
import { IssueStatus } from '../types/civic';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Button, ButtonLink } from '../components/ui/Button';
import { MetricCard } from '../components/issues/MetricCard';
import { IssueCard } from '../components/issues/IssueCard';
import { IssueMap } from '../components/issues/IssueMap';
import { EmptyState, LoadingSkeleton } from '../components/ui/StateViews';

export const CitizenDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { issues, isLoading, authReady, userId, syncError, continueAsGuest, toggleUpvote, userName } =
    useIssues();
  const { center: mapCenter, status: locationStatus, retry: retryLocation } = useUserLocation();

  const myIssues = useMemo(
    () => issues.filter((issue) => issue.isMine),
    [issues],
  );

  const nearbyIssues = useMemo(
    () => issues.filter((issue) => !issue.isMine).slice(0, 3),
    [issues],
  );

  const counts = useMemo(() => {
    const pending = issues.filter((i) => i.status === IssueStatus.PENDING).length;
    const inProgress = issues.filter((i) => i.status === IssueStatus.IN_PROGRESS).length;
    const resolved = issues.filter((i) => i.status === IssueStatus.RESOLVED).length;
    return {
      total: issues.length,
      pending,
      inProgress,
      resolved,
    };
  }, [issues]);

  const showUnavailable = (authReady && !userId) || (Boolean(syncError) && issues.length === 0);
  const unavailableHelper =
    authReady && !userId ? 'Sign in to view live counts' : 'Unable to load live counts';

  const displayName = userName || 'Citizen';

  return (
    <DashboardLayout
      portalLabel="Citizen Portal"
      breadcrumb="CivicLens / Citizen Portal"
      pageTitle="Dashboard Overview"
      navItems={CITIZEN_NAV_ITEMS}
      userName={displayName}
      userSubtitle="Citizen Profile"
      headerAction={
        <ButtonLink to="/citizen/report" variant="primary" size="md" className="w-full sm:w-auto">
          <Plus className="w-4 h-4" />
          Report New Issue
        </ButtonLink>
      }
    >
      {/* Welcome section */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#0891B2] mb-1">Welcome back</p>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B1B3B] tracking-tight break-words">
            {userName ? `Hello, ${userName}` : 'CivicLens Citizen Portal'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-xl leading-relaxed">
            Submit local infrastructure problems, track resolution timelines, upvote nearby
            reports, or reopen completed issues if repairs remain incomplete.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 shrink-0 w-full md:w-auto">
          <ButtonLink to="/citizen/report" variant="navy" size="md" className="w-full sm:w-auto">
            Report New Issue
          </ButtonLink>
          <ButtonLink to="/citizen/explore" variant="secondary" size="md" className="w-full sm:w-auto">
            Explore Issues
          </ButtonLink>
        </div>
      </section>

      {authReady && !userId && (
        <div className="mb-6 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#0B1B3B]">
            Sign in with email or continue as a guest citizen to load live reports and save your submissions.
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

      {/* Summary metric cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 mb-8" aria-label="Complaint summary metrics">
        <MetricCard
          label="Total Reports"
          value={showUnavailable ? '—' : counts.total}
          helper={
            showUnavailable
              ? unavailableHelper
              : counts.total === 0
                ? 'No reports submitted yet'
                : `${myIssues.length} submitted by you`
          }
          accent="navy"
        />
        <MetricCard
          label="Pending"
          value={showUnavailable ? '—' : counts.pending}
          helper={showUnavailable ? unavailableHelper : 'Awaiting initial review'}
          accent="amber"
        />
        <MetricCard
          label="In Progress"
          value={showUnavailable ? '—' : counts.inProgress}
          helper={showUnavailable ? unavailableHelper : 'Assigned to field crew'}
          accent="blue"
        />
        <MetricCard
          label="Completed"
          value={showUnavailable ? '—' : counts.resolved}
          helper={showUnavailable ? unavailableHelper : 'Completed with photo'}
          accent="emerald"
        />
      </section>

      {/* Recent complaints */}
      <section className="mb-10">
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0B1B3B]">
              Your Recent Complaints
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Reports you submit appear here immediately
            </p>
          </div>
          {myIssues.length > 0 && (
            <Link
              to="/citizen/explore"
              className="inline-flex items-center gap-1 text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {isLoading && issues.length === 0 ? (
          <LoadingSkeleton rows={4} />
        ) : !userId && authReady ? (
          <EmptyState
            title="Sign in to view your reports"
            description="Continue as a guest citizen or sign in with your account to sync live reports across devices."
            actionLabel="Continue as Guest"
            onAction={() => void continueAsGuest()}
          />
        ) : syncError && issues.length === 0 ? (
          <EmptyState
            title="Unable to load live reports"
            description="Check the error banner above and tap Retry once Cloud Firestore is reachable."
          />
        ) : myIssues.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {myIssues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                onToggleUpvote={toggleUpvote}
                compact
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No complaints submitted yet"
            description="When you report a pothole, overflowing bin, damaged streetlight, drainage blockage, or water leak, it will show up here with live status updates."
            actionLabel="Report Your First Issue"
            onAction={() => navigate('/citizen/report')}
          />
        )}
      </section>

      {/* Neighborhood map */}
      <section className="mb-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 mb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0B1B3B]">
              Neighborhood Issue Map
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {locationStatus === 'granted'
                ? 'Centered on your current browser location'
                : locationStatus === 'denied'
                  ? 'Location permission denied — showing default area center.'
                  : 'Showing default area — allow location access to center near you'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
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
            <Link
              to="/citizen/explore"
              className="inline-flex items-center gap-1 min-h-[36px] text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
            >
              Full map &amp; filters
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
        <IssueMap
          issues={issues}
          center={mapCenter}
          heightClass="h-[260px] sm:h-[300px]"
          fitBounds={issues.length > 0}
          onIssueClick={(issueId) => navigate(`/issues/${issueId}`)}
          emptyMessage="No issues reported in this area yet. Submit a report to drop the first pin."
        />
      </section>

      {/* Nearby civic issues */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0B1B3B]">
              Nearby Civic Issues
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Community reports shared by other residents
            </p>
          </div>
        </div>

        {nearbyIssues.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {nearbyIssues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                onToggleUpvote={toggleUpvote}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No community reports nearby"
            description="Reports submitted by other residents will appear here once available."
          />
        )}
      </section>
    </DashboardLayout>
  );
};
