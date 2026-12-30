import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, MapPin } from 'lucide-react';
import { Issue } from '../../types/civic';
import { Card } from '../ui/Card';
import { IssueImage } from '../ui/IssueImage';
import { SeverityIndicator, StatusBadge } from '../ui/Badges';

interface IssueCardProps {
  issue: Issue;
  isUpvoted?: boolean;
  onToggleUpvote?: (id: string) => void;
  showDistance?: boolean;
  compact?: boolean;
}

export const IssueCard: React.FC<IssueCardProps> = ({
  issue,
  isUpvoted,
  onToggleUpvote,
  showDistance = false,
  compact = false,
}) => {
  const upvoted = isUpvoted !== undefined ? isUpvoted : Boolean(issue.upvotedByMe);

  return (
    <Card padding="none" className="overflow-hidden flex flex-col h-full transition-colors hover:border-slate-300">
      {!compact && (
        <Link to={`/issues/${issue.id}`} className="block relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
          <IssueImage
            src={issue.imageUrl}
            alt={issue.title}
            issueId={issue.id}
            photoKind="before"
            shouldFetch={Boolean(issue.hasBeforePhoto && !issue.imageUrl)}
            className="w-full h-full transition-transform duration-300 hover:scale-[1.02]"
          />
          {(issue.captureSource === 'gallery' || !issue.locationVerified) && (
            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[11px] font-medium text-white">
              Location not verified
            </span>
          )}
        </Link>
      )}

      <div className="p-4 sm:p-5 flex flex-col flex-1 min-w-0">
        {/* Quiet unboxed metadata line */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1.5 min-w-0">
          <span className="truncate min-w-0">
            {issue.category}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{issue.id}</span>
          </span>
          <StatusBadge status={issue.status} />
        </div>

        <p className="text-xs font-medium text-[#0891B2] mb-1.5 truncate">
          {issue.department}
        </p>

        <Link
          to={`/issues/${issue.id}`}
          className="font-display text-base font-semibold text-[#0B1B3B] hover:text-[#2563EB] transition-colors leading-snug mb-1.5 break-words"
        >
          {issue.title}
        </Link>

        <p className="text-sm text-slate-600 leading-relaxed line-clamp-2 mb-4 break-words">
          {issue.description}
        </p>

        <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-3 min-w-0">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-600 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{issue.location}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <SeverityIndicator severity={issue.severity} />
              {showDistance && issue.distanceKm !== undefined ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums whitespace-nowrap">{issue.distanceKm.toFixed(1)} km away</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums whitespace-nowrap">{issue.reportedDate}</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleUpvote?.(issue.id)}
            aria-pressed={upvoted}
            title={upvoted ? 'Remove your upvote' : 'I see this too'}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[58px] px-3 rounded-lg text-xs font-medium border transition-colors shrink-0 cursor-pointer ${
              upvoted
                ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            <ArrowUp className="w-3.5 h-3.5" strokeWidth={2} />
            <span className="font-mono tabular-nums">{issue.upvotes}</span>
          </button>
        </div>
      </div>
    </Card>
  );
};
