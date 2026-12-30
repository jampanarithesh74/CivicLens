import React from 'react';
import { PublicHeader } from '../components/layout/PublicHeader';
import { PublicFooter } from '../components/layout/PublicFooter';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { ButtonLink } from '../components/ui/Button';

export const NotFoundPage: React.FC = () => (
  <div className="min-h-screen flex flex-col bg-[#F4F7FB]">
    <PublicHeader />
    <main className="flex-1 flex items-center justify-center px-4 py-16 sm:py-20">
      <div className="w-full max-w-md text-center bg-white border border-slate-200 rounded-xl p-6 sm:p-10">
        <p className="font-mono text-sm font-semibold text-[#2563EB] mb-2">404</p>
        <h1 className="font-display text-2xl font-bold text-[#0B1B3B] mb-2">
          Page not found
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          The route you requested does not exist in this CivicLens workspace.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-3">
          <ButtonLink to="/" variant="primary" size="md" className="w-full sm:w-auto">
            Back to Home
          </ButtonLink>
          <ButtonLink to="/citizen/explore" variant="secondary" size="md" className="w-full sm:w-auto">
            Explore Issues
          </ButtonLink>
        </div>
      </div>
    </main>
    <PublicFooter />
    <MobileBottomNav />
  </div>
);
