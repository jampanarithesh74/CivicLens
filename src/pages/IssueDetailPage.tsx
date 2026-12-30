import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, onSnapshot, type Timestamp } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useIssues } from '../context/IssuesContext';
import { DEFAULT_MUNICIPAL_CORPORATION, getAllKnownDepartments, resolveDepartment } from '../config/departments';
import { buildFirestoreErrorInfo, getDb, OperationType } from '../lib/firebase';
import { ADMIN_NAV_ITEMS, CITIZEN_NAV_ITEMS } from '../data/navigation';
import { Issue, IssueStatus } from '../types/civic';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Card } from '../components/ui/Card';
import { Button, ButtonLink } from '../components/ui/Button';
import { SeverityIndicator, StatusBadge } from '../components/ui/Badges';
import { IssueImage } from '../components/ui/IssueImage';
import { IssueMap } from '../components/issues/IssueMap';
import { ResolveIssueModal } from '../components/issues/ResolveIssueModal';
import { ComplaintDraftModal } from '../components/issues/ComplaintDraftModal';
import { EmptyState, LoadingSkeleton } from '../components/ui/StateViews';

const VALID_ISSUE_ID_PATTERN = /^[a-zA-Z0-9_-]{3,64}$/;

const TIMELINE_STEPS: Array<{ key: IssueStatus; title: string; subtitle: string }> = [
  { key: IssueStatus.PENDING, title: 'Reported', subtitle: 'Logged & awaiting review' },
  { key: IssueStatus.IN_PROGRESS, title: 'In Progress', subtitle: 'Department team assigned' },
  { key: IssueStatus.RESOLVED, title: 'Completed', subtitle: 'Verified with evidence photo' },
];

function getStepIndex(status: IssueStatus): number {
  if (status === IssueStatus.RESOLVED) return 2;
  if (status === IssueStatus.IN_PROGRESS) return 1;
  return 0;
}

export const IssueDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    getIssueById,
    isLoading,
    authReady,
    userId,
    adminCheckDone,
    syncError,
    continueAsGuest,
    toggleUpvote,
    updateIssueStatus,
    updateIssueDepartment,
    reopenIssue,
    isAdmin,
    departmentMapping,
    userName: storedUserName,
  } = useIssues();

  const listIssue = id ? getIssueById(id) : undefined;
  const [liveIssueDoc, setLiveIssueDoc] = useState<Issue | null>(null);
  const [liveDocLoading, setLiveDocLoading] = useState<boolean>(false);
  const [liveDocError, setLiveDocError] = useState<string | null>(null);
  const [liveDocUpvoted, setLiveDocUpvoted] = useState<boolean | null>(null);

  // Real-time document listener so direct links, refreshes, and issues beyond
  // the 150-item feed query stay live across devices.
  useEffect(() => {
    const firestoreDb = getDb();
    if (!authReady || !userId || !firestoreDb || !id || !VALID_ISSUE_ID_PATTERN.test(id)) {
      setLiveIssueDoc(null);
      setLiveDocLoading(false);
      setLiveDocError(null);
      return;
    }

    setLiveDocLoading(true);
    setLiveDocError(null);
    const unsub = onSnapshot(
      doc(firestoreDb, 'issues', id),
      (snap) => {
        if (!snap.exists()) {
          setLiveIssueDoc(null);
          setLiveDocLoading(false);
          return;
        }
        const data = snap.data() as Issue & { createdAt?: Timestamp | null; beforePhotoUrl?: string };
        setLiveIssueDoc({
          ...data,
          id: data.id || snap.id,
          department:
            data.department || resolveDepartment(data.category, DEFAULT_MUNICIPAL_CORPORATION),
          imageUrl: data.beforePhotoUrl || '',
          afterImageUrl: undefined,
          createdAtMs: data.createdAt?.toMillis?.() ?? undefined,
          isMine: Boolean(userId && data.reportedByUid === userId),
          timeline: Array.isArray(data.timeline) ? data.timeline : [],
        });
        setLiveDocLoading(false);
      },
      (error) => {
        const info = buildFirestoreErrorInfo(error, OperationType.GET, `issues/${id}`);
        console.error('Firestore Error:', JSON.stringify(info));
        setLiveDocError('Could not load this issue from Cloud Firestore.');
        setLiveDocLoading(false);
      },
    );

    return unsub;
  }, [authReady, userId, id]);

  // Only needed when the issue is not already in the real-time feed list
  useEffect(() => {
    const firestoreDb = getDb();
    if (!authReady || !userId || !firestoreDb || !id || listIssue || !VALID_ISSUE_ID_PATTERN.test(id)) {
      setLiveDocUpvoted(null);
      return;
    }

    return onSnapshot(
      doc(firestoreDb, 'users', userId, 'upvotes', id),
      (snap) => {
        setLiveDocUpvoted(snap.exists());
      },
      () => {
        setLiveDocUpvoted(null);
      },
    );
  }, [authReady, userId, id, listIssue]);

  const issue = liveIssueDoc
    ? {
        ...liveIssueDoc,
        imageUrl: listIssue?.imageUrl || liveIssueDoc.imageUrl,
        afterImageUrl: listIssue?.afterImageUrl || liveIssueDoc.afterImageUrl,
        upvotedByMe: listIssue ? listIssue.upvotedByMe : Boolean(liveDocUpvoted),
      }
    : listIssue;

  const [showResolveModal, setShowResolveModal] = useState(false);
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [showReopenForm, setShowReopenForm] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenSubmitting, setReopenSubmitting] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [deptUpdating, setDeptUpdating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const showAdminControls = Boolean(userId && adminCheckDone && isAdmin);
  const navItems = showAdminControls ? ADMIN_NAV_ITEMS : CITIZEN_NAV_ITEMS;
  const portalLabel = showAdminControls ? 'Municipal Admin' : 'Citizen Portal';
  const userName = showAdminControls ? storedUserName || 'Administrator' : storedUserName || 'Citizen';
  const userSubtitle = showAdminControls ? 'Admin Console' : 'Citizen Profile';
  const departmentOptions = Array.from(
    new Set([
      ...getAllKnownDepartments(departmentMapping),
      ...(issue?.department ? [issue.department] : []),
    ]),
  );

  if ((isLoading || liveDocLoading) && !issue) {
    return (
      <DashboardLayout
        portalLabel={portalLabel}
        breadcrumb={`CivicLens / Issues / ${id || 'Loading'}`}
        pageTitle="Loading Issue..."
        navItems={navItems}
        userName={userName}
        userSubtitle={userSubtitle}
      >
        <LoadingSkeleton rows={5} />
      </DashboardLayout>
    );
  }

  if (!userId && authReady && !issue) {
    return (
      <DashboardLayout
        portalLabel={portalLabel}
        breadcrumb={`CivicLens / Issues / ${id || 'Details'}`}
        pageTitle="Sign In to View Issue"
        navItems={navItems}
        userName={userName}
        userSubtitle={userSubtitle}
      >
        <Card padding="md" className="max-w-lg mx-auto text-center space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0B1B3B]">
            Sign in required to load live issue details
          </h2>
          <p className="text-sm text-slate-600">
            Continue as a guest citizen or sign in with your account to view this report from Cloud Firestore.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-2.5">
            <Button type="button" variant="primary" size="md" onClick={() => void continueAsGuest()}>
              Continue as Guest
            </Button>
            <ButtonLink to="/login" variant="secondary" size="md">
              Sign In
            </ButtonLink>
          </div>
        </Card>
      </DashboardLayout>
    );
  }

  if (!issue) {
    return (
      <DashboardLayout
        portalLabel={portalLabel}
        breadcrumb={`CivicLens / Issues / ${id || 'Unknown'}`}
        pageTitle={liveDocError || syncError ? 'Could Not Load Issue' : 'Issue Not Found'}
        navItems={navItems}
        userName={userName}
        userSubtitle={userSubtitle}
      >
        <EmptyState
          title={liveDocError || syncError ? 'Unable to load issue record' : 'Issue record not found'}
          description={
            liveDocError ||
            syncError ||
            'This complaint ID could not be located in Cloud Firestore.'
          }
          actionLabel="Back to Explore"
          onAction={() => navigate('/citizen/explore')}
        />
      </DashboardLayout>
    );
  }

  const currentStepIdx = getStepIndex(issue.status);

  const handleStatusSelect = async (nextStatus: IssueStatus) => {
    setFeedback(null);
    if (statusUpdating || nextStatus === issue.status) return;

    if (nextStatus === IssueStatus.RESOLVED) {
      setShowResolveModal(true);
      return;
    }

    setStatusUpdating(true);
    try {
      const result = await updateIssueStatus(issue.id, nextStatus);
      if (result.ok) {
        const label =
          nextStatus === IssueStatus.IN_PROGRESS ? 'In Progress (Assigned)' : nextStatus;
        setFeedback({ type: 'success', message: `Status updated to ${label}.` });
      } else if (result.error) {
        setFeedback({ type: 'error', message: result.error });
      }
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleConfirmResolution = async (afterImageUrl: string, note: string) => {
    setStatusUpdating(true);
    try {
      const result = await updateIssueStatus(issue.id, IssueStatus.RESOLVED, {
        afterImageUrl,
        note,
      });
      if (result.ok) {
        setShowResolveModal(false);
        setFeedback({ type: 'success', message: 'Issue marked Completed with evidence photo.' });
      }
      return result;
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleReopenSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (reopenSubmitting) return;
    setFeedback(null);
    setReopenSubmitting(true);
    try {
      const result = await reopenIssue(issue.id, reopenReason);
      if (result.ok) {
        setReopenReason('');
        setShowReopenForm(false);
        setFeedback({ type: 'success', message: 'Issue reopened and returned to Pending review.' });
      } else if (result.error) {
        setFeedback({ type: 'error', message: result.error });
      }
    } finally {
      setReopenSubmitting(false);
    }
  };

  const handleDepartmentChange = async (nextDepartment: string) => {
    if (deptUpdating) return;
    setFeedback(null);
    setDeptUpdating(true);
    try {
      const result = await updateIssueDepartment(issue.id, nextDepartment);
      if (result.ok) {
        setFeedback({ type: 'success', message: `Department updated to ${nextDepartment}.` });
      } else if (result.error) {
        setFeedback({ type: 'error', message: result.error });
      }
    } finally {
      setDeptUpdating(false);
    }
  };

  return (
    <DashboardLayout
      portalLabel={portalLabel}
      breadcrumb={`CivicLens / Issues / ${issue.id}`}
      pageTitle={issue.title}
      navItems={navItems}
      userName={userName}
      userSubtitle={userSubtitle}
      headerAction={
        <ButtonLink to={showAdminControls ? '/admin' : '/citizen/explore'} variant="secondary" size="sm" className="w-full sm:w-auto">
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </ButtonLink>
      }
    >
      <div className="space-y-6">
        {/* Summary & Actions Header */}
        <Card padding="md">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
            <div className="space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-medium text-[#0B1B3B] tabular-nums">{issue.id}</span>
                <span aria-hidden="true">·</span>
                <span>{issue.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#0891B2]">{issue.department}</span>
                <span aria-hidden="true">·</span>
                <span>{issue.district}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Reported {issue.reportedDate}</span>
                {(issue.reopenedCount ?? 0) > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-red-700 tabular-nums">
                      Reopened {issue.reopenedCount}x
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge status={issue.status} />
                <SeverityIndicator severity={issue.severity} />
                <span className="text-xs text-slate-600">
                  {issue.captureSource === 'camera' && issue.locationVerified
                    ? `GPS verified capture${
                        issue.gpsAccuracyMeters !== undefined
                          ? ` (±${issue.gpsAccuracyMeters} m)`
                          : ''
                      }`
                    : 'Location not verified (gallery upload)'}
                </span>
              </div>

              {issue.severityReason && (
                <p className="text-xs text-slate-600 bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2 max-w-2xl">
                  <span className="font-semibold text-[#0B1B3B]">
                    {issue.aiAnalyzed ? 'AI severity reason:' : 'Severity reason:'}
                  </span>{' '}
                  {issue.severityReason}
                </p>
              )}

              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B1B3B] tracking-tight break-words">
                {issue.title}
              </h2>

              <p className="text-sm text-slate-600 leading-relaxed max-w-3xl break-words">
                {issue.description}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 break-words">
                  <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" strokeWidth={1.8} />
                  {issue.location}
                </span>
                <span className="font-mono text-slate-500 tabular-nums">{issue.coordinates}</span>
                <span className="text-slate-500">
                  Captured {issue.capturedAt || issue.reportedDate}
                </span>
                <span className="text-slate-500">Reported by {issue.reportedBy}</span>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 shrink-0 w-full lg:w-auto">
              <Button
                type="button"
                variant={issue.upvotedByMe ? 'primary' : 'secondary'}
                size="md"
                onClick={() => toggleUpvote(issue.id)}
                aria-pressed={Boolean(issue.upvotedByMe)}
                className="w-full sm:w-auto"
              >
                <ArrowUp className="w-4 h-4" />
                <span>I see this too</span>
                <span className="font-mono tabular-nums ml-1">{issue.upvotes}</span>
              </Button>

              <Button
                type="button"
                variant="navy"
                size="md"
                onClick={() => setShowComplaintModal(true)}
                className="w-full sm:w-auto"
              >
                <Mail className="w-4 h-4" />
                <span>Generate Complaint</span>
              </Button>

              {issue.status === IssueStatus.RESOLVED && (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => setShowReopenForm((prev) => !prev)}
                  className="w-full sm:w-auto"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reopen Issue</span>
                </Button>
              )}
            </div>
          </div>

          {showReopenForm && (
            <form
              onSubmit={handleReopenSubmit}
              className="mt-5 pt-5 border-t border-slate-200 space-y-3 max-w-xl"
            >
              <label htmlFor="reopen-reason" className="block text-sm font-medium text-[#0B1B3B]">
                Why should this completed issue be reopened?
              </label>
              <textarea
                id="reopen-reason"
                rows={2}
                maxLength={500}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Explain what still requires repair..."
                className="w-full p-3 rounded-lg border border-slate-300 text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <div className="flex items-center gap-2">
                <Button type="submit" variant="navy" size="sm" disabled={reopenSubmitting}>
                  {reopenSubmitting ? 'Reopening...' : 'Confirm Reopen'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={reopenSubmitting}
                  onClick={() => setShowReopenForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {/* Admin status & department change strip — strictly hidden from citizens */}
          {showAdminControls && (
            <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#0B1B3B]">Admin Review &amp; Progress Controls</p>
                  <p className="text-xs text-slate-500">
                    Click <strong>Review &amp; Assign</strong> to assign this report, then <strong>Mark as Completed</strong> with an evidence photo when finished.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                  {issue.status === IssueStatus.PENDING && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={statusUpdating}
                      onClick={() => void handleStatusSelect(IssueStatus.IN_PROGRESS)}
                      className="w-full sm:w-auto"
                    >
                      {statusUpdating ? (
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
                      disabled={statusUpdating}
                      onClick={() => setShowResolveModal(true)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark as Completed
                    </button>
                  )}
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto">
                    {[IssueStatus.PENDING, IssueStatus.IN_PROGRESS, IssueStatus.RESOLVED].map((status) => {
                      const active = issue.status === status;
                      const label =
                        status === IssueStatus.IN_PROGRESS
                          ? 'Assigned'
                          : status === IssueStatus.RESOLVED
                            ? 'Completed'
                            : 'Pending';
                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={statusUpdating}
                          onClick={() => void handleStatusSelect(status)}
                          className={`flex-1 sm:flex-none min-h-[44px] sm:min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-white text-[#0B1B3B] shadow-sm'
                              : 'text-slate-600 hover:text-[#0B1B3B]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <label htmlFor="detail-admin-dept" className="text-xs font-semibold text-[#0B1B3B]">
                  Assigned Department
                </label>
                <select
                  id="detail-admin-dept"
                  value={issue.department}
                  disabled={deptUpdating}
                  onChange={(e) => void handleDepartmentChange(e.target.value)}
                  className="w-full sm:w-72 h-11 sm:h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60"
                >
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {feedback && (
            <p
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`mt-3 text-xs font-medium rounded-lg px-3 py-2 border ${
                feedback.type === 'error'
                  ? 'text-red-800 bg-red-50 border-red-200'
                  : 'text-[#1D4ED8] bg-[#EFF6FF] border-[#BFDBFE]'
              }`}
            >
              {feedback.message}
            </p>
          )}
        </Card>

        {/* Timeline */}
        <Card padding="md">
          <div className="mb-5">
            <h3 className="font-display text-base font-semibold text-[#0B1B3B]">
              Resolution Timeline
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Reported &gt; In Progress &gt; Completed
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            {TIMELINE_STEPS.map((step, index) => {
              const completed = index <= currentStepIdx;
              const isCurrent = index === currentStepIdx;
              return (
                <div
                  key={step.key}
                  className={`rounded-lg border p-4 transition-colors ${
                    completed
                      ? isCurrent
                        ? 'border-[#2563EB] bg-[#EFF6FF]'
                        : 'border-emerald-200 bg-emerald-50/70'
                      : 'border-slate-200 bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                      0{index + 1}
                    </span>
                    {completed && (
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-white ${
                          isCurrent && step.key !== IssueStatus.RESOLVED
                            ? 'bg-[#2563EB]'
                            : 'bg-[#16A34A]'
                        }`}
                      >
                        <Check className="w-3 h-3" strokeWidth={2.5} />
                      </span>
                    )}
                  </div>
                  <p className="font-display text-sm font-semibold text-[#0B1B3B]">
                    {step.title}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{step.subtitle}</p>
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-4">
            <h4 className="text-xs font-semibold text-slate-500">Activity History</h4>
            <ol className="space-y-3.5">
              {issue.timeline.map((event) => (
                <li key={event.id} className="flex items-start gap-3">
                  <span
                    className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                      event.status === IssueStatus.RESOLVED
                        ? 'bg-[#16A34A]'
                        : event.status === IssueStatus.IN_PROGRESS
                          ? 'bg-[#EAB308]'
                          : 'bg-[#DC2626]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <span className="font-semibold text-[#0B1B3B]">
                        {event.label === 'Resolved' ? 'Completed' : event.label}
                      </span>
                      <span className="text-xs text-slate-500">{event.actor}</span>
                      <span className="text-xs text-slate-400 font-mono tabular-nums">
                        {event.timestamp}
                      </span>
                    </div>
                    {event.note && (
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{event.note}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </Card>

        {/* Evidence Photos & Map */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card padding="md" className={issue.status === IssueStatus.RESOLVED && (issue.afterImageUrl || issue.hasAfterPhoto) ? 'lg:col-span-7' : 'lg:col-span-6'}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#0B1B3B]">
                {issue.status === IssueStatus.RESOLVED && (issue.afterImageUrl || issue.hasAfterPhoto)
                  ? 'Before & After Evidence'
                  : 'Submitted Photo Evidence'}
              </h3>
              <Link
                to="/citizen/explore"
                className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
              >
                All issues
              </Link>
            </div>

            {issue.status === IssueStatus.RESOLVED && (issue.afterImageUrl || issue.hasAfterPhoto) ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-medium text-slate-600 mb-2">Before (Reported)</p>
                    <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                      <IssueImage
                        src={issue.imageUrl}
                        alt={`Before repair photo: ${issue.title}`}
                        issueId={issue.id}
                        photoKind="before"
                        shouldFetch={Boolean(issue.hasBeforePhoto && !issue.imageUrl)}
                        className="w-full h-full"
                      />
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-emerald-800 mb-2">After (Completed)</p>
                    <div className="aspect-[4/3] rounded-lg overflow-hidden border border-emerald-300 bg-slate-100">
                      <IssueImage
                        src={issue.afterImageUrl || ''}
                        alt={`After repair photo: ${issue.title}`}
                        issueId={issue.id}
                        photoKind="after"
                        shouldFetch={Boolean(issue.hasAfterPhoto && !issue.afterImageUrl)}
                        className="w-full h-full"
                      />
                    </div>
                  </div>
                </div>
                {issue.resolutionNote && (
                  <p className="text-xs text-slate-600 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
                    <strong className="font-semibold text-emerald-900">Resolution note:</strong>{' '}
                    {issue.resolutionNote}
                  </p>
                )}
              </div>
            ) : (
              <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                <IssueImage
                  src={issue.imageUrl}
                  alt={issue.title}
                  issueId={issue.id}
                  photoKind="before"
                  shouldFetch={Boolean(issue.hasBeforePhoto && !issue.imageUrl)}
                  className="w-full h-full"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3.5 py-2.5 text-[11px] font-mono text-white">
                  {issue.captureSource === 'camera' && issue.locationVerified
                    ? `${issue.capturedAt || issue.reportedDate} · ${issue.coordinates}${
                        issue.gpsAccuracyMeters !== undefined
                          ? ` (±${issue.gpsAccuracyMeters} m)`
                          : ''
                      }`
                    : `Location not verified · ${issue.capturedAt || issue.reportedDate}`}
                </div>
              </div>
            )}
          </Card>

          <Card padding="md" className={issue.status === IssueStatus.RESOLVED && (issue.afterImageUrl || issue.hasAfterPhoto) ? 'lg:col-span-5' : 'lg:col-span-6'}>
            <div className="mb-4">
              <h3 className="font-display text-base font-semibold text-[#0B1B3B]">
                Issue Location
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {issue.location} · <span className="font-mono tabular-nums">{issue.coordinates}</span>
              </p>
            </div>
            <IssueMap
              issues={[issue]}
              center={[issue.lat, issue.lng]}
              zoom={16}
              heightClass="h-[250px] sm:h-[290px]"
            />
          </Card>
        </div>
      </div>

      {showResolveModal && (
        <ResolveIssueModal
          issue={issue}
          onClose={() => setShowResolveModal(false)}
          onConfirm={handleConfirmResolution}
        />
      )}

      {showComplaintModal && (
        <ComplaintDraftModal
          issue={issue}
          onClose={() => setShowComplaintModal(false)}
        />
      )}
    </DashboardLayout>
  );
};
