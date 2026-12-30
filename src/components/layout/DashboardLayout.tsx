import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogIn, LogOut, Menu, X } from 'lucide-react';
import { useIssues } from '../../context/IssuesContext';
import { Logo } from '../ui/Logo';
import { SyncStatusBanner } from '../ui/SyncStatusBanner';
import { MobileBottomNav } from './MobileBottomNav';

export interface SidebarNavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  end?: boolean;
}

interface DashboardLayoutProps {
  portalLabel: string;
  pageTitle: string;
  breadcrumb: string;
  navItems: SidebarNavItem[];
  userName: string;
  userSubtitle: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  portalLabel,
  pageTitle,
  breadcrumb,
  navItems,
  userName,
  userSubtitle,
  headerAction,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const { userId, isAdmin, isGuest, userEmail, userName: ctxUserName, signOutUser } = useIssues();

  const resolvedUserName = userId
    ? ctxUserName || (isGuest ? 'Guest Citizen' : userEmail || userName)
    : 'Not signed in';
  const resolvedSubtitle = userId
    ? isAdmin
      ? userEmail || 'Administrator'
      : isGuest
        ? 'Guest session'
        : userEmail || userSubtitle
    : 'Sign in to sync reports';

  const handleSignOut = async () => {
    setSidebarOpen(false);
    await signOutUser();
    navigate('/login');
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0B1B3B] text-white">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <Link to="/" onClick={() => setSidebarOpen(false)}>
          <Logo variant="light" size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-md text-slate-300 hover:text-white hover:bg-white/10"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-5 pt-5 pb-2">
        <p className="text-xs font-medium text-slate-400">{portalLabel}</p>
      </div>

      <nav className="flex-1 px-3 space-y-1 overflow-y-auto" aria-label={`${portalLabel} navigation`}>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10">
        <div className="flex items-center gap-3 mb-3 px-1">
          <div className="w-9 h-9 rounded-lg bg-[#1E3A6E] text-[#93C5FD] flex items-center justify-center font-display text-sm font-semibold shrink-0">
            {resolvedUserName
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">{resolvedUserName}</p>
            <p className="text-xs text-slate-400 truncate">{resolvedSubtitle}</p>
          </div>
        </div>
        {userId ? (
          <div className="space-y-1">
            {isGuest && (
              <Link
                to="/register"
                onClick={() => setSidebarOpen(false)}
                className="w-full flex items-center justify-center min-h-[40px] px-3 rounded-lg text-xs font-medium bg-white/10 text-white hover:bg-white/20 transition-colors"
              >
                Register to Keep Reports
              </Link>
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>Sign Out</span>
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            onClick={() => setSidebarOpen(false)}
            className="w-full flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-lg text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" strokeWidth={1.8} />
            <span>Sign In</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7FB]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-[800] lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#071229]/60"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-xl pb-[env(safe-area-inset-bottom)] bg-[#0B1B3B]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-[700] min-h-16 bg-white border-b border-slate-200 px-3 sm:px-6 lg:px-8 py-2 sm:py-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg text-[#0B1B3B] hover:bg-slate-100 shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">{breadcrumb}</p>
              <h1 className="font-display text-base sm:text-lg font-semibold text-[#0B1B3B] truncate leading-tight">
                {pageTitle}
              </h1>
            </div>
          </div>

          {headerAction && (
            <div className="w-full sm:w-auto sm:shrink-0 flex flex-wrap items-center gap-2">
              {headerAction}
            </div>
          )}
        </header>

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-[calc(88px+env(safe-area-inset-bottom))] lg:pb-8 max-w-7xl w-full mx-auto min-w-0">
          <SyncStatusBanner className="mb-5" />
          {children}
        </main>
      </div>

      <MobileBottomNav />
    </div>
  );
};
