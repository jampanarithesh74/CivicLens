import React from 'react';
import { NavLink } from 'react-router-dom';
import { Compass, FilePlus2, Home, LayoutDashboard } from 'lucide-react';
import { useIssues } from '../../context/IssuesContext';
import { UserRole } from '../../types/civic';

export const MobileBottomNav: React.FC = () => {
  const { activeRole } = useIssues();
  const dashboardPath = activeRole === UserRole.ADMIN ? '/admin' : '/citizen';

  const items = [
    { label: 'Home', to: '/', icon: Home, end: true },
    { label: 'Explore', to: '/citizen/explore', icon: Compass, end: false },
    { label: 'Report', to: '/citizen/report', icon: FilePlus2, end: false },
    { label: 'Dashboard', to: dashboardPath, icon: LayoutDashboard, end: true },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-[600] lg:hidden bg-white/98 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(11,27,59,0.06)]"
    >
      <div className="grid grid-cols-4 h-16">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.label}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'text-[#2563EB]'
                    : 'text-slate-600 hover:text-[#0B1B3B]'
                }`
              }
            >
              <Icon className="w-5 h-5 shrink-0" strokeWidth={1.85} />
              <span className="leading-none truncate max-w-full px-1">{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};
