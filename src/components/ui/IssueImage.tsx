import React, { useEffect, useState } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';
import { useIssues } from '../../context/IssuesContext';

interface IssueImageProps {
  src: string;
  alt: string;
  className?: string;
  issueId?: string;
  photoKind?: 'before' | 'after';
  shouldFetch?: boolean;
}

export const IssueImage: React.FC<IssueImageProps> = ({
  src,
  alt,
  className = '',
  issueId,
  photoKind = 'before',
  shouldFetch = false,
}) => {
  const { getIssuePhoto } = useIssues();
  const [resolvedSrc, setResolvedSrc] = useState<string>(src);
  const [loading, setLoading] = useState<boolean>(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);

    // If a direct photo source (data URL or asset path) is already present, use it immediately.
    if (src && (!shouldFetch || src.startsWith('data:'))) {
      setResolvedSrc(src);
      setLoading(false);
      return;
    }

    if (!issueId || !shouldFetch) {
      setResolvedSrc(src);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    void getIssuePhoto(issueId, photoKind)
      .then((fetchedUrl) => {
        if (cancelled) return;
        setResolvedSrc(fetchedUrl || src);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setResolvedSrc(src);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [src, issueId, photoKind, shouldFetch, getIssuePhoto]);

  if (loading && !resolvedSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-400 ${className}`}
        role="status"
        aria-label={`Loading ${alt}`}
      >
        <Loader2 className="w-5 h-5 animate-spin mb-1" />
        <span className="text-[11px] font-medium">Loading photo...</span>
      </div>
    );
  }

  if (hasError || !resolvedSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-6 h-6 mb-1.5 text-slate-400" strokeWidth={1.5} />
        <span className="text-xs font-medium px-3 text-center">Image unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover ${className}`}
    />
  );
};
