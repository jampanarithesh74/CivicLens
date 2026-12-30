import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { useIssues } from '../../context/IssuesContext';
import { Logo } from '../ui/Logo';

export const PublicFooter: React.FC = () => {
  const { isAdmin } = useIssues();

  return (
    <footer className="bg-[#0B1B3B] text-slate-300 border-t border-[#132852] pb-[calc(72px+env(safe-area-inset-bottom))] lg:pb-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-white/10">
          <div className="md:col-span-1">
            <Logo variant="light" size="md" />
            <p className="mt-4 text-sm text-slate-300 leading-relaxed max-w-xs">
              Report it. Track it. Resolve it. A structured civic reporting interface connecting residents with municipal response teams.
            </p>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-4">Platform</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/citizen/explore" className="hover:text-white transition-colors">
                  Explore Issues
                </Link>
              </li>
              <li>
                <Link to="/citizen/report" className="hover:text-white transition-colors">
                  Report an Issue
                </Link>
              </li>
              <li>
                <Link to="/citizen" className="hover:text-white transition-colors">
                  Citizen Dashboard
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-4">Accounts</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/login" className="hover:text-white transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-white transition-colors">
                  Create Account
                </Link>
              </li>
              {isAdmin && (
                <li>
                  <Link to="/admin" className="hover:text-white transition-colors">
                    Admin Dashboard
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-4">Civic Desk</h3>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#06B6D4] shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>support@civiclens.example</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#06B6D4] shrink-0 mt-0.5" strokeWidth={1.75} />
                <span className="tabular-nums">+1 (555) 204-1180</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#06B6D4] shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>Municipal Civic Center, 200 Plaza Way</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <p>© 2026 CivicLens. Report it. Track it. Resolve it.</p>
          <p>Reports synced in real time via Cloud Firestore.</p>
        </div>
      </div>
    </footer>
  );
};
