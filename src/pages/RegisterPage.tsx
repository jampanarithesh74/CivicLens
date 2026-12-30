import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { HERO_CITY_IMAGE } from '../data/catalog';
import { Logo } from '../components/ui/Logo';
import { Button, ButtonLink } from '../components/ui/Button';
import { IssueImage } from '../components/ui/IssueImage';
import { PrototypeNotice } from '../components/ui/StateViews';

interface FormState {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

type FormErrors = Partial<Record<keyof FormState, string>>;

export const RegisterPage: React.FC = () => {
  const [form, setForm] = useState<FormState>({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [validatedPreview, setValidatedPreview] = useState(false);

  const updateField = (field: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (validatedPreview) {
      setValidatedPreview(false);
    }
  };

  const validate = () => {
    const next: FormErrors = {};
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const digitsOnly = form.phone.replace(/\D/g, '');

    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      next.fullName = 'Please enter your full name.';
    }
    if (!emailPattern.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (digitsOnly.length < 10) {
      next.phone = 'Enter a valid phone number (at least 10 digits).';
    }
    if (form.password.length < 8) {
      next.password = 'Password must be at least 8 characters.';
    }
    if (form.confirmPassword !== form.password) {
      next.confirmPassword = 'Passwords do not match.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    setValidatedPreview(true);
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F4F7FB]">
      {/* Left visual panel */}
      <div className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-[#0B1B3B] flex-col justify-between p-12 text-white">
        <IssueImage
          src={HERO_CITY_IMAGE}
          alt="CivicLens city avenue architecture"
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
            Help keep your neighborhood clear, lit, and well maintained.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Creating a citizen profile will allow you to follow your own reports and receive
            resolution updates once account services are connected in Stage 2.
          </p>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Report it. Track it. Resolve it.
        </div>
      </div>

      {/* Right form panel */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 sm:px-8 py-8 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-lg mx-auto">
          <div className="lg:hidden mb-8">
            <Link to="/">
              <Logo variant="dark" size="md" />
            </Link>
          </div>

          <div className="mb-7">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1B3B] tracking-tight">
              Create your account
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Complete the registration form below to preview the citizen onboarding flow.
            </p>
          </div>

          {validatedPreview ? (
            <div className="bg-white border border-slate-200 rounded-xl p-7 space-y-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0B1B3B]">
                    Form validation passed
                  </h2>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    Your details are formatted correctly. No account has been saved because
                    authentication and database persistence are planned for a later stage.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 pt-2">
                <ButtonLink to="/citizen" variant="primary" size="md" className="w-full sm:w-auto">
                  Preview Citizen Dashboard
                </ButtonLink>
                <ButtonLink to="/login" variant="secondary" size="md" className="w-full sm:w-auto">
                  Return to Sign In
                </ButtonLink>
              </div>
            </div>
          ) : (
            <>
              <PrototypeNotice
                className="mb-6"
                message="Stage 1 preview: account registration validates inputs on the client without creating a live database record."
              />

              <form onSubmit={handleSubmit} noValidate className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-4">
                <div>
                  <label htmlFor="reg-name" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    value={form.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    placeholder="Enter your full name"
                    className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                      errors.fullName ? 'border-red-500' : 'border-slate-300'
                    }`}
                  />
                  {errors.fullName && <p className="mt-1 text-xs text-red-700">{errors.fullName}</p>}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-email" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="you@example.com"
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                        errors.email ? 'border-red-500' : 'border-slate-300'
                      }`}
                    />
                    {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
                  </div>

                  <div>
                    <label htmlFor="reg-phone" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                      Phone Number
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      placeholder="+1 555 204 1180"
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                        errors.phone ? 'border-red-500' : 'border-slate-300'
                      }`}
                    />
                    {errors.phone && <p className="mt-1 text-xs text-red-700">{errors.phone}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-password" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                      Password
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      value={form.password}
                      onChange={(e) => updateField('password', e.target.value)}
                      placeholder="Minimum 8 characters"
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                        errors.password ? 'border-red-500' : 'border-slate-300'
                      }`}
                    />
                    {errors.password && <p className="mt-1 text-xs text-red-700">{errors.password}</p>}
                  </div>

                  <div>
                    <label htmlFor="reg-confirm" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      id="reg-confirm"
                      type="password"
                      value={form.confirmPassword}
                      onChange={(e) => updateField('confirmPassword', e.target.value)}
                      placeholder="Re-enter password"
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                        errors.confirmPassword ? 'border-red-500' : 'border-slate-300'
                      }`}
                    />
                    {errors.confirmPassword && (
                      <p className="mt-1 text-xs text-red-700">{errors.confirmPassword}</p>
                    )}
                  </div>
                </div>

                <div className="pt-2">
                  <Button type="submit" variant="primary" size="lg" fullWidth>
                    Create Account
                  </Button>
                </div>
              </form>
            </>
          )}

          <p className="mt-6 text-center text-sm text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#2563EB] hover:text-[#1D4ED8]">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
