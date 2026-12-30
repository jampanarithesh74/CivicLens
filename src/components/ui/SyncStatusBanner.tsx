import React from 'react';
import { AlertTriangle, ExternalLink, RefreshCw, WifiOff, X } from 'lucide-react';
import { useIssues } from '../../context/IssuesContext';
import { getFirebaseProjectId } from '../../lib/firebase';
import { Button } from './Button';

export const SyncStatusBanner: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { isOffline, syncError, needsAnonymousAuthSetup, clearStorageError, retrySync } = useIssues();

  if (!isOffline && !syncError) return null;

  const projectId = getFirebaseProjectId();
  const authProvidersUrl = projectId
    ? `https://console.firebase.google.com/project/${projectId}/authentication/providers`
    : 'https://console.firebase.google.com/';

  return (
    <div className={`space-y-2 ${className}`}>
      {isOffline && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950"
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              You appear to be offline. Showing cached data if available; reconnect to sync live updates.
            </span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={retrySync}
            className="w-full sm:w-auto shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </Button>
        </div>
      )}

      {syncError && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-900"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span className="leading-relaxed break-words">{syncError}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {needsAnonymousAuthSetup && (
              <a
                href={authProvidersUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-red-300 bg-white text-red-800 hover:bg-red-100/70 text-xs font-medium whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Firebase Auth
              </a>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={retrySync}
              className="flex-1 sm:flex-none"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </Button>
            <button
              type="button"
              onClick={clearStorageError}
              aria-label="Dismiss error message"
              className="inline-flex items-center justify-center w-11 h-11 sm:w-9 sm:h-9 rounded-lg text-red-700 hover:bg-red-100 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
