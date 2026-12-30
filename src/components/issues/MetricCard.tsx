import React from 'react';
import { Card } from '../ui/Card';

interface MetricCardProps {
  label: string;
  value: number | string;
  helper?: string;
  accent?: 'navy' | 'amber' | 'blue' | 'emerald';
}

const accentDotColors = {
  navy: 'bg-[#0B1B3B]',
  amber: 'bg-amber-600',
  blue: 'bg-[#2563EB]',
  emerald: 'bg-emerald-600',
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  helper,
  accent = 'navy',
}) => (
  <Card padding="md" className="flex flex-col justify-between">
    <div className="flex items-center justify-between gap-2 mb-3">
      <span className="text-sm font-medium text-slate-600">{label}</span>
      <span className={`w-2 h-2 rounded-[2px] ${accentDotColors[accent]}`} aria-hidden="true" />
    </div>
    <p className="font-display text-3xl font-bold text-[#0B1B3B] tabular-nums tracking-tight">
      {value}
    </p>
    {helper && <p className="mt-1.5 text-xs text-slate-500">{helper}</p>}
  </Card>
);
