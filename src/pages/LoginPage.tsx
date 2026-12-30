import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, User } from 'lucide-react';
import { HERO_CITY_IMAGE } from '../data/catalog';
import { UserRole } from '../types/civic';
import { useIssues } from '../context/IssuesContext';
import { Logo } from '../components/ui/Logo';
import { Button } from '../components/ui/Button';
import { IssueImage } from '../components/ui/IssueImage';
import { PrototypeNotice } from '../components/ui/StateViews';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { setActiveRole } = useIssues();
  const [role, setRole] = useState<UserRole>(UserRole.CITIZEN);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const validate = () => {
    const nextErrors: { email?: string; password?: string } = {};
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!email.trim()) {
      nextErrors.email = 'Please enter your email address.';
    } else if (!emailPattern.test(email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }

    if (!password.trim()) {
      nextErrors.password = 'Please enter your password.';
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    setActiveRole(role);
    navigate(role === UserRole.ADMIN ? '/admin' : '/citizen');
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
            Switch between the Citizen and Administrator views to explore the full Stage 1
            interface. Live authentication will be connected in the next stage.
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

          <div className="mb-7">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1B3B] tracking-tight">
              Sign in to CivicLens
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Select a workspace role and continue into the interface prototype.
            </p>
          </div>

          <PrototypeNotice
            className="mb-6"
            message="UI prototype only: submitting this validated form routes you to the selected dashboard without authenticating against a backend."
          />

          <form onSubmit={handleSubmit} noValidate className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5">
            {/* Role selection */}
            <div>
              <span className="block text-sm font-medium text-[#0B1B3B] mb-2">
                Workspace Role
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setRole(UserRole.CITIZEN)}
                  aria-pressed={role === UserRole.CITIZEN}
                  className={`flex items-center justify-center gap-2 min-h-[44px] rounded-md text-sm font-medium transition-colors cursor-pointer ${
                    role === UserRole.CITIZEN
                      ? 'bg-white text-[#0B1B3B] shadow-sm'
                      : 'text-slate-600 hover:text-[#0B1B3B]'
                  }`}
                >
                  <User className="w-4 h-4" strokeWidth={1.8} />
                  <span>Citizen</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRole(UserRole.ADMIN)}
                  aria-pressed={role === UserRole.ADMIN}
                  className={`flex items-center justify-center gap-2 min-h-[44px] rounded-md text-sm font-medium transition-colors cursor-pointer ${
                    role === UserRole.ADMIN
                      ? 'bg-white text-[#0B1B3B] shadow-sm'
                      : 'text-slate-600 hover:text-[#0B1B3B]'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.8} />
                  <span>Administrator</span>
                </button>
              </div>
            </div>

            {/* Email */}
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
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
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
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

            <Button type="submit" variant="primary" size="lg" fullWidth>
              Continue as {role === UserRole.ADMIN ? 'Administrator' : 'Citizen'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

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
