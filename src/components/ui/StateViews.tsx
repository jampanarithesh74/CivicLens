import React from 'react';
import { Inbox, Info } from 'lucide-react';
import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="flex flex-col items-center justify-center text-center py-14 px-6 bg-white border border-slate-200 rounded-xl">
    <div className="w-11 h-11 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mb-4">
      <Inbox className="w-5 h-5" strokeWidth={1.75} />
    </div>
    <h3 className="font-display text-base font-semibold text-[#0B1B3B] mb-1">{title}</h3>
    <p className="text-sm text-slate-600 max-w-md mb-5">{description}</p>
    {actionLabel && onAction && (
      <Button variant="secondary" size="sm" onClick={onAction}>
        {actionLabel}
      </Button>
    )}
  </div>
);

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="space-y-3" role="status" aria-label="Loading content">
    {Array.from({ length: rows }).map((_, index) => (
      <div
        key={index}
        className="h-14 rounded-lg bg-slate-200/70 animate-pulse"
      />
    ))}
  </div>
);

export const PrototypeNotice: React.FC<{ message: string; className?: string }> = ({
  message,
  className = '',
}) => (
  <div
    className={`flex items-start gap-3 px-4 py-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-sm text-[#0B1B3B] ${className}`}
  >
    <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" strokeWidth={1.8} />
    <p className="leading-relaxed">{message}</p>
  </div>
);
