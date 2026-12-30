import React from 'react';
import { BarChart3 } from 'lucide-react';
import { DistributionItem } from '../../types/civic';
import { Card } from '../ui/Card';

interface DistributionChartProps {
  title: string;
  subtitle: string;
  items: DistributionItem[];
  emptyMessage?: string;
}

export const DistributionChart: React.FC<DistributionChartProps> = ({
  title,
  subtitle,
  items,
  emptyMessage = 'No reports have been logged yet. Distribution bars will appear once issues are submitted.',
}) => {
  const totalCount = items.reduce((sum, item) => sum + item.count, 0);

  return (
    <Card padding="md" className="h-full flex flex-col">
      <div className="mb-5">
        <h2 className="font-display text-base font-semibold text-[#0B1B3B]">{title}</h2>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>

      {totalCount === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 rounded-lg bg-[#F8FAFC] border border-dashed border-slate-200">
          <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 text-slate-400 flex items-center justify-center mb-3">
            <BarChart3 className="w-5 h-5" strokeWidth={1.6} />
          </div>
          <p className="text-sm font-medium text-[#0B1B3B] mb-1">No data yet</p>
          <p className="text-xs text-slate-500 max-w-xs leading-relaxed">{emptyMessage}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const safePercentage = Number.isFinite(item.percentage) ? item.percentage : 0;
            return (
              <div key={item.label}>
                <div className="flex items-baseline justify-between gap-2 mb-1.5">
                  <span className="text-sm font-medium text-slate-700">{item.label}</span>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {item.count} {item.count === 1 ? 'report' : 'reports'} · {safePercentage}%
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.colorClass}`}
                    style={{ width: `${safePercentage}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
