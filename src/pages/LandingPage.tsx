import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import {
  CATEGORY_CATALOG,
  HERO_CITY_IMAGE,
} from '../data/catalog';
import { useIssues } from '../context/IssuesContext';
import { IssueStatus } from '../types/civic';
import { PublicHeader } from '../components/layout/PublicHeader';
import { PublicFooter } from '../components/layout/PublicFooter';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { ButtonLink } from '../components/ui/Button';
import { IssueImage } from '../components/ui/IssueImage';
import { SyncStatusBanner } from '../components/ui/SyncStatusBanner';

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Capture and locate the problem',
    description:
      'Snap a photo of a pothole, overflowing bin, broken lamp, blocked drain, or water leak. Add a clear note and pinpoint the street location.',
  },
  {
    number: '02',
    title: 'Review and prioritize for dispatch',
    description:
      'Municipal teams sort incoming reports by category and severity so urgent hazards near schools, crossings, and main roads move first.',
  },
  {
    number: '03',
    title: 'Track status through resolution',
    description:
      'Follow every complaint from pending review to active repair and closure, with residents able to surface recurring issues via community upvotes.',
  },
];

export const LandingPage: React.FC = () => {
  const { issues, isAdmin, authReady, userId, syncError } = useIssues();

  const impactStats = useMemo(() => {
    if (!userId && authReady) {
      return [
        { label: 'Issues tracked', value: '—', detail: 'Sign in to view live counts' },
        { label: 'Completed rate', value: '—', detail: 'Sign in to view live counts' },
        { label: 'Open reports', value: '—', detail: 'Sign in to view live counts' },
        { label: 'Active districts', value: '—', detail: 'Sign in to view live counts' },
      ];
    }
    if (syncError && issues.length === 0) {
      return [
        { label: 'Issues tracked', value: '—', detail: 'Unable to load live counts' },
        { label: 'Completed rate', value: '—', detail: 'Unable to load live counts' },
        { label: 'Open reports', value: '—', detail: 'Unable to load live counts' },
        { label: 'Active districts', value: '—', detail: 'Unable to load live counts' },
      ];
    }
    const total = issues.length;
    const resolved = issues.filter((i) => i.status === IssueStatus.RESOLVED).length;
    const open = total - resolved;
    const districts = new Set(issues.map((i) => i.district)).size;
    const resolvedPct = total === 0 ? '—' : `${Math.round((resolved / total) * 100)}%`;

    return [
      {
        label: 'Issues tracked',
        value: String(total),
        detail: total === 0 ? 'No reports logged yet' : 'Across logged submissions',
      },
      {
        label: 'Completed rate',
        value: resolvedPct,
        detail: total === 0 ? 'Waiting for first resolution' : `${resolved} verified with after photo`,
      },
      {
        label: 'Open reports',
        value: String(open),
        detail: open === 0 ? 'No open issues' : 'Pending review or in progress',
      },
      {
        label: 'Active districts',
        value: String(districts),
        detail: districts === 0 ? 'No districts reported yet' : 'Mapped with OpenStreetMap',
      },
    ];
  }, [issues, authReady, userId, syncError]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB]">
      <PublicHeader />

      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SyncStatusBanner className="my-4" />
        </div>
        {/* Hero section */}
        <section className="bg-white border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-sm font-medium text-[#2563EB] mb-4">
                  CivicLens · Report it. Track it. Resolve it.
                </p>

                <h1 className="font-display text-[clamp(2.25rem,4.2vw,3.5rem)] font-bold text-[#0B1B3B] leading-[1.08] tracking-tight text-balance mb-5">
                  Your City. Your Voice. Your Impact.
                </h1>

                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                  A structured civic platform for reporting road potholes, garbage overflow,
                  damaged streetlights, drainage blockages, and water leakage—so neighborhoods
                  stay safe and maintenance teams act on clear evidence.
                </p>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                  <ButtonLink to="/citizen/report" variant="primary" size="lg" className="w-full sm:w-auto">
                    Report an Issue
                    <ArrowRight className="w-4 h-4" />
                  </ButtonLink>
                  <ButtonLink to="/citizen/explore" variant="secondary" size="lg" className="w-full sm:w-auto">
                    Explore Issues
                  </ButtonLink>
                </div>

                <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
                  <Link
                    to="/citizen"
                    className="font-medium text-[#0B1B3B] hover:text-[#2563EB] transition-colors"
                  >
                    Open Citizen Portal
                  </Link>
                  {isAdmin && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <Link
                        to="/admin"
                        className="font-medium text-[#0B1B3B] hover:text-[#2563EB] transition-colors"
                      >
                        Open Admin Console
                      </Link>
                    </>
                  )}
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <Link
                    to="/register"
                    className="font-medium text-[#0B1B3B] hover:text-[#2563EB] transition-colors"
                  >
                    Register Account
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[280px] sm:min-h-[360px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <IssueImage
                    src={HERO_CITY_IMAGE}
                    alt="Clean modern city boulevard and pedestrian civic plaza in morning light"
                    className="w-full h-full lg:absolute lg:inset-0"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Community impact metrics */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-px">
          <div className="bg-white border-x border-b border-slate-200/80 rounded-b-xl px-6 sm:px-8 py-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-6 mb-6 border-b border-slate-100">
              <h2 className="font-display text-sm font-semibold text-[#0B1B3B]">
                Community Impact Snapshot
              </h2>
              <p className="text-xs text-slate-500">
                Live counts calculated from submitted reports
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {impactStats.map((stat) => (
                <div key={stat.label}>
                  <p className="font-display text-3xl sm:text-4xl font-bold text-[#0B1B3B] tabular-nums tracking-tight">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-800">{stat.label}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{stat.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-medium text-[#0891B2] mb-2">How It Works</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1B3B] tracking-tight text-balance">
              Three direct steps from street observation to verified repair
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.number}
                className="bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between"
              >
                <div>
                  <span className="font-mono text-sm font-semibold text-[#2563EB] tabular-nums">
                    {step.number}.
                  </span>
                  <h3 className="font-display text-lg font-semibold text-[#0B1B3B] mt-3 mb-2.5">
                    {step.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Issue Categories */}
        <section id="categories" className="bg-white border-y border-slate-200/80 py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
              <div className="max-w-xl">
                <p className="text-sm font-medium text-[#0891B2] mb-2">Issue Categories</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1B3B] tracking-tight text-balance">
                  Focused reporting across essential urban infrastructure
                </h2>
              </div>
              <ButtonLink to="/citizen/explore" variant="outline" size="md">
                Browse All Reports
              </ButtonLink>
            </div>

            {/* Asymmetric 6-col bento grid: 2 featured + 3 standard */}
            <div className="grid grid-cols-1 md:grid-cols-6 gap-6">
              {CATEGORY_CATALOG.map((item, index) => {
                const spanClass = index < 2 ? 'md:col-span-3' : 'md:col-span-2';
                const aspectClass = index < 2 ? 'aspect-[16/10]' : 'aspect-[4/3]';
                return (
                  <Link
                    key={item.category}
                    to={`/citizen/explore?category=${encodeURIComponent(item.category)}`}
                    className={`${spanClass} group bg-[#F4F7FB] border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-colors hover:border-[#2563EB]/50`}
                  >
                    <div className={`${aspectClass} w-full bg-slate-200 overflow-hidden`}>
                      <IssueImage
                        src={item.imageUrl}
                        alt={item.shortLabel}
                        className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <p className="text-xs text-slate-500 mb-1.5">
                        {item.department}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {issues.filter((i) => i.category === item.category).length} reports
                        </span>
                      </p>
                      <h3 className="font-display text-lg font-semibold text-[#0B1B3B] group-hover:text-[#2563EB] transition-colors mb-1.5">
                        {item.shortLabel}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom conversion band */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="bg-[#0B1B3B] rounded-2xl px-6 sm:px-12 py-12 sm:py-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance mb-3">
                Ready to see how CivicLens structures complaints and municipal workflows?
              </h2>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                Explore the citizen reporting flow, map neighborhood issues, or inspect
                the administrator overview console to manage and resolve complaints.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 shrink-0 w-full lg:w-auto">
              <ButtonLink to="/citizen/report" variant="primary" size="lg" className="w-full sm:w-auto">
                Report an Issue
              </ButtonLink>
              <ButtonLink
                to={isAdmin ? '/admin' : '/citizen/explore'}
                variant="secondary"
                size="lg"
                className="bg-white/10 text-white border-white/20 hover:bg-white/20 w-full sm:w-auto"
              >
                {isAdmin ? 'Open Admin View' : 'Explore Issues'}
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
      <MobileBottomNav />
    </div>
  );
};
