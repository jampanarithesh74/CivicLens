import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useIssues } from '../../context/IssuesContext';
import { Logo } from '../ui/Logo';
import { ButtonLink } from '../ui/Button';

export const PublicHeader: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const { userId, isAdmin, isGuest, userName, signOutUser } = useIssues();

  const handleSignOut = async () => {
    setMobileOpen(false);
    await signOutUser();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-[700] bg-white/95 backdrop-blur border-b border-slate-200/90">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand wordmark */}
        <Link to="/" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded shrink-0">
          <Logo variant="dark" size="md" />
        </Link>

        {/* Zone 2: Concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600" aria-label="Primary navigation">
          <Link to="/#how-it-works" className="hover:text-[#0B1B3B] transition-colors whitespace-nowrap shrink-0">
            How It Works
          </Link>
          <Link to="/#categories" className="hover:text-[#0B1B3B] transition-colors whitespace-nowrap shrink-0">
            Categories
          </Link>
          <Link to="/citizen/explore" className="hover:text-[#0B1B3B] transition-colors whitespace-nowrap shrink-0">
            Explore
          </Link>
          {isAdmin && (
            <Link to="/admin" className="hover:text-[#0B1B3B] transition-colors whitespace-nowrap shrink-0">
              Admin
            </Link>
          )}
          {userId ? (
            <div className="flex items-center gap-3 pl-2 border-l border-slate-200">
              <Link
                to={isAdmin ? '/admin' : '/citizen'}
                className="text-xs font-medium text-[#0B1B3B] hover:text-[#2563EB] truncate max-w-[140px]"
              >
                {userName || (isGuest ? 'Guest Citizen' : 'Citizen')}
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <Link to="/login" className="hover:text-[#0B1B3B] transition-colors whitespace-nowrap shrink-0">
              Sign In
            </Link>
          )}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="hidden md:flex items-center shrink-0">
          <ButtonLink to="/citizen/report" variant="primary" size="md">
            Report an Issue
          </ButtonLink>
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg text-[#0B1B3B] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile navigation panel */}
      {mobileOpen && (
        <div className="md:hidden bg-white border-t border-slate-200 px-4 py-3 space-y-1 shadow-lg max-h-[calc(100dvh-4rem)] overflow-y-auto">
          <Link
            to="/#how-it-works"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            How It Works
          </Link>
          <Link
            to="/#categories"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Categories
          </Link>
          <Link
            to="/citizen/explore"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Explore Issues
          </Link>
          <Link
            to="/citizen"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Citizen Dashboard
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Admin Dashboard
            </Link>
          )}
          {userId ? (
            <>
              <div className="px-3 py-2 text-xs text-slate-500 border-t border-slate-100 mt-1">
                Signed in as{' '}
                <strong className="text-[#0B1B3B]">
                  {userName || (isGuest ? 'Guest Citizen' : 'Citizen')}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full flex items-center gap-2 min-h-[44px] px-3 rounded-lg text-sm font-medium text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign In
            </Link>
          )}
          <div className="pt-2 pb-1">
            <ButtonLink
              to="/citizen/report"
              variant="primary"
              fullWidth
              onClick={() => setMobileOpen(false)}
            >
              Report an Issue
            </ButtonLink>
          </div>
        </div>
      )}
    </header>
  );
};
