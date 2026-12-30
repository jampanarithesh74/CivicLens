import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Loader2, LogOut, User } from 'lucide-react';
import { HERO_CITY_IMAGE } from '../data/catalog';
import { useIssues } from '../context/IssuesContext';
import { Logo } from '../components/ui/Logo';
import { Button, ButtonLink } from '../components/ui/Button';
import { IssueImage } from '../components/ui/IssueImage';
import { SyncStatusBanner } from '../components/ui/SyncStatusBanner';

interface LoginLocationState {
  from?: string;
  reason?: 'admin-required' | 'sign-in-required';
}

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? null;

  const {
    userId,
    isAdmin,
    isGuest,
    userEmail,
    userName,
    signInWithEmail,
    continueAsGuest,
    signOutUser,
  } = useIssues();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  const validate = () => {
    const nextErrors: { email?: string; password?: string } = {};
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!email.trim()) {
      nextErrors.email = 'Please enter your email address.';
    } else if (!emailPattern.test(email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }

    if (!password) {
      nextErrors.password = 'Please enter your password.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting || guestLoading) return;
    setAuthError('');
    if (!validate()) return;

    setSubmitting(true);
    const result = await signInWithEmail(email, password);
    setSubmitting(false);

    if (!result.ok) {
      setAuthError(result.error || 'Could not sign in. Please try again.');
      return;
    }

    if (result.isAdmin) {
      navigate('/admin', { replace: true });
    } else {
      navigate('/citizen', { replace: true });
    }
  };

  const handleGuestContinue = async () => {
    if (submitting || guestLoading) return;
    setAuthError('');
    setGuestLoading(true);
    const result = await continueAsGuest();
    setGuestLoading(false);

    if (!result.ok) {
      setAuthError(result.error || 'Could not start a guest session right now.');
      return;
    }

    navigate('/citizen', { replace: true });
  };

  const handleSignOut = async () => {
    setAuthError('');
    await signOutUser();
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F4F7FB]">
      {/* Left visual panel */}
      <div className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-[#0B1B3B] flex-col justify-between p-12 text-white">
        <IssueImage
          src={HERO_CITY_IMAGE}
          alt="CivicLens municipal district plaza"
          className="absolute inset-0 w-full h-full opacity-30"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#071229] via-[#0B1B3B]/80 to-[#0B1B3B]/70"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <Link to="/" className="inline-flex">
            <Logo variant="light" size="md" />
          </Link>
        </div>

        <div className="relative z-10 max-w-md">
          <h2 className="font-display text-3xl font-bold leading-tight tracking-tight text-balance mb-4">
            Coordinated reporting for safer, better-maintained streets.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Sign in with your email and password or continue as a guest citizen to report
            issues and upvote neighborhood complaints. Administrator access is verified
            automatically by account permissions.
          </p>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Report it. Track it. Resolve it.
        </div>
      </div>

      {/* Right form panel */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 sm:px-8 py-8 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-md mx-auto">
          <div className="lg:hidden mb-8">
            <Link to="/">
              <Logo variant="dark" size="md" />
            </Link>
          </div>

          <SyncStatusBanner className="mb-5" />

          <div className="mb-7">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1B3B] tracking-tight">
              Sign in to CivicLens
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Use your registered email and password, or continue as a guest citizen.
            </p>
          </div>

          {state?.reason === 'admin-required' && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            >
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Administrator access is restricted to authorized accounts registered in{' '}
                <span className="font-mono text-xs">admins/&#123;uid&#125;</span>. Sign in with
                an administrator account to open <span className="font-mono text-xs">/admin</span>.
              </span>
            </div>
          )}

          {state?.reason === 'sign-in-required' && !userId && (
            <div
              role="status"
              className="mb-5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-sm text-[#0B1B3B]"
            >
              Please sign in with an administrator account to access the Admin Console.
            </div>
          )}

          {userId && (
            <div className="mb-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">Currently signed in</p>
                  <p className="font-display text-base font-semibold text-[#0B1B3B] truncate">
                    {userName || (isGuest ? 'Guest Citizen' : 'Citizen')}
                  </p>
                  <p className="text-xs text-slate-600 truncate">
                    {isGuest
                      ? 'Guest session (anonymous)'
                      : isAdmin
                        ? `${userEmail || ''} · Administrator`
                        : userEmail || 'Registered citizen'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <ButtonLink
                  to={isAdmin ? '/admin' : '/citizen'}
                  variant="primary"
                  size="md"
                  className="flex-1"
                >
                  Open {isAdmin ? 'Admin Console' : 'Citizen Portal'}
                </ButtonLink>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => void handleSignOut()}
                  className="flex-1"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </Button>
              </div>

              {isGuest && (
                <p className="text-xs text-slate-600 pt-1 border-t border-slate-100">
                  Want to keep your guest reports permanently?{' '}
                  <Link to="/register" className="font-semibold text-[#2563EB] hover:text-[#1D4ED8]">
                    Register to link this account
                  </Link>
                  .
                </p>
              )}
            </div>
          )}

          {!userId || state?.reason === 'admin-required' ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5">
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {authError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-red-900"
                  >
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                {/* Email */}
                <div>
                  <label htmlFor="login-email" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                      if (authError) setAuthError('');
                    }}
                    placeholder="you@example.com"
                    className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      errors.email ? 'border-red-500' : 'border-slate-300'
                    }`}
                  />
                  {errors.email && (
                    <p className="mt-1.5 text-xs text-red-700">{errors.email}</p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <label htmlFor="login-password" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                      if (authError) setAuthError('');
                    }}
                    placeholder="Enter your password"
                    className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      errors.password ? 'border-red-500' : 'border-slate-300'
                    }`}
                  />
                  {errors.password && (
                    <p className="mt-1.5 text-xs text-red-700">{errors.password}</p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  disabled={submitting || guestLoading}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign In
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </Button>
              </form>

              {!userId && (
                <>
                  <div className="relative flex items-center py-1">
                    <div className="flex-1 border-t border-slate-200" />
                    <span className="px-3 text-xs text-slate-400">or</span>
                    <div className="flex-1 border-t border-slate-200" />
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    fullWidth
                    disabled={submitting || guestLoading}
                    onClick={() => void handleGuestContinue()}
                  >
                    {guestLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Starting guest session...
                      </>
                    ) : (
                      <>
                        <User className="w-4 h-4" />
                        Continue as Guest Citizen
                      </>
                    )}
                  </Button>
                </>
              )}
            </div>
          ) : null}

          <p className="mt-6 text-center text-sm text-slate-600">
            New to CivicLens?{' '}
            <Link to="/register" className="font-semibold text-[#2563EB] hover:text-[#1D4ED8]">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
