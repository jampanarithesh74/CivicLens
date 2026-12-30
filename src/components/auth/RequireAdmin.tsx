import React from 'react';
import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useIssues } from '../../context/IssuesContext';

interface RequireAdminProps {
  children: React.ReactElement;
}

export const RequireAdmin: React.FC<RequireAdminProps> = ({ children }) => {
  const { authReady, userId, adminCheckDone, isAdmin } = useIssues();

  if (!authReady || (userId && !adminCheckDone)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] p-4">
        <div
          role="status"
          className="bg-white border border-slate-200 rounded-xl px-6 py-8 flex flex-col items-center gap-3 max-w-sm w-full text-center"
        >
          <Loader2 className="w-6 h-6 text-[#2563EB] animate-spin" />
          <p className="font-display text-base font-semibold text-[#0B1B3B]">
            Checking administrator access
          </p>
          <p className="text-xs text-slate-500">
            Verifying your account permissions with Cloud Firestore...
          </p>
        </div>
      </div>
    );
  }

  if (!userId) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: '/admin', reason: 'sign-in-required' }}
      />
    );
  }

  if (!isAdmin) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: '/admin', reason: 'admin-required' }}
      />
    );
  }

  return children;
};
