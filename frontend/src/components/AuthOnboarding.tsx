import React, { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  SPECIALTIES,
  type AuthUser,
  type Clinic,
  type SpecialtyId,
  type UserRole,
} from '../types/clinic';

type AuthMode = 'password' | 'otp_request' | 'otp_verify' | 'forgot_request' | 'forgot_reset';

interface AuthOnboardingProps {
  onAuthenticated: (params: {
    user: AuthUser;
    clinic: Clinic;
    token: string;
  }) => void;
  onBackToWebsite?: () => void;
}

const ROLE_PRESETS: Array<{
  role: UserRole;
  label: string;
  email: string;
  badge: string;
}> = [
  { role: 'doctor', label: 'Doctor', email: 'doctor@curaos.health', badge: 'All Clinic Facilities' },
  { role: 'assistant', label: 'Assistant', email: 'assistant@curaos.health', badge: 'Timetable, Approvals & Walk-In' },
];

export const AuthOnboarding: React.FC<AuthOnboardingProps> = ({
  onAuthenticated,
  onBackToWebsite,
}) => {
  const [mode, setMode] = useState<AuthMode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [specialty, setSpecialty] = useState<SpecialtyId>('dentist');

  // OTP & Reset state
  const [otpPurpose, setOtpPurpose] = useState<'login_otp' | 'two_factor'>('login_otp');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const finalizeLogin = async (token: string, user: AuthUser) => {
    let clinic: Clinic = {
      id: '11111111-1111-1111-1111-111111111111',
      name: 'Aurelia Health & Wellness',
      slug: 'aurelia-health',
      specialty,
      city: 'Bengaluru',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      role: user.role,
    };

    try {
      const res = await apiFetch<{ clinics: Clinic[] }>('/clinics', { token });
      if (res.clinics?.[0]) {
        const existing = res.clinics[0];
        if (!existing.specialtyLocked && existing.specialty !== specialty) {
          const setupRes = await apiFetch<{ clinic: Clinic }>('/clinics/setup-specialty', {
            method: 'POST',
            token,
            body: JSON.stringify({ specialty }),
          }).catch(() => null);
          clinic = { ...(setupRes?.clinic ?? existing), role: user.role };
        } else {
          clinic = { ...existing, role: user.role };
        }
      }
    } catch {
      // Keep default clinic fallback
    }

    if (rememberMe) {
      localStorage.setItem('curaos_session_token', token);
    } else {
      sessionStorage.setItem('curaos_session_token', token);
    }

    onAuthenticated({ user, clinic, token });
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsLoading(true);

    try {
      const res = await apiFetch<{
        token?: string;
        user?: AuthUser;
        requiresTwoFactor?: boolean;
        devOtpPreview?: string;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, rememberMe }),
      });

      if (res.requiresTwoFactor) {
        setOtpPurpose('two_factor');
        setOtpCode('');
        setDevOtpHint(res.devOtpPreview ?? null);
        setNotice('Two-Factor Authentication is enabled. Enter the 6-digit verification code.');
        setMode('otp_verify');
        return;
      }

      if (res.token && res.user) {
        await finalizeLogin(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsLoading(true);

    try {
      const res = await apiFetch<{
        sent: boolean;
        message: string;
        devOtpPreview?: string;
      }>('/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ email, purpose: 'login_otp' }),
      });
      setOtpPurpose('login_otp');
      setOtpCode('');
      setDevOtpHint(res.devOtpPreview ?? null);
      setNotice(res.message);
      setMode('otp_verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          email,
          code: otpCode.trim(),
          purpose: otpPurpose,
          rememberMe,
        }),
      });
      await finalizeLogin(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsLoading(true);

    try {
      const res = await apiFetch<{
        sent: boolean;
        message: string;
        devOtpPreview?: string;
      }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setOtpCode('');
      setNewPassword('');
      setDevOtpHint(res.devOtpPreview ?? null);
      setNotice(res.message);
      setMode('forgot_reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate password reset.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await apiFetch<{ reset: boolean; message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email,
          code: otpCode.trim(),
          newPassword,
        }),
      });
      setDevOtpHint(null);
      setPassword(newPassword);
      setNotice(res.message);
      setMode('password');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Brand & Security Column */}
        <div className="lg:col-span-5 space-y-6 animate-fade-up">
          {onBackToWebsite && (
            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Clinic Website</span>
            </button>
          )}
          <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white border border-slate-200/80 shadow-xs">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white">
              <Activity className="h-3.5 w-3.5" />
            </span>
            <span className="text-xs font-semibold tracking-tight text-slate-800">
              CuraOS Health Cloud · Secure Portal
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 leading-[1.15]">
              Enterprise-grade clinical access control.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Role-scoped access for Doctors, Receptionists, Admins, and Assistants—with
              scrypt password encryption, OTP verification, optional 2FA, and full session auditability.
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            {[
              '4 RBAC Roles: Admin, Doctor, Receptionist & Assistant',
              'scrypt encrypted passwords, 6-digit OTP & Forgot Password',
              'Remember Me TTL, active session revocation & Login History',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          {/* Quick Role Switcher for Testing */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Demo Role Accounts (Password: Password@123)
              </span>
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {ROLE_PRESETS.map((preset) => {
                const selected = email.toLowerCase() === preset.email;
                return (
                  <button
                    key={preset.role}
                    type="button"
                    onClick={() => {
                      setEmail(preset.email);
                      setPassword('');
                      setError(null);
                    }}
                    className={`text-left px-3 py-2 rounded-xl border text-xs transition cursor-pointer ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-semibold">{preset.label}</div>
                    <div
                      className={`text-[10px] ${
                        selected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {preset.badge}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-7 animate-scale-in">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {mode === 'password' && 'Sign in to CuraOS'}
                  {mode === 'otp_request' && 'Passwordless OTP Sign In'}
                  {mode === 'otp_verify' &&
                    (otpPurpose === 'two_factor'
                      ? 'Two-Factor Verification'
                      : 'Enter Verification Code')}
                  {mode === 'forgot_request' && 'Reset Your Password'}
                  {mode === 'forgot_reset' && 'Set a New Password'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {mode === 'password' && 'Authenticate with your encrypted clinic credentials.'}
                  {mode === 'otp_request' && 'Receive a 6-digit one-time code to sign in.'}
                  {mode === 'otp_verify' && `Enter the 6-digit code sent to ${email}`}
                  {mode === 'forgot_request' && 'We will send a 6-digit recovery OTP to your email.'}
                  {mode === 'forgot_reset' && 'Verify your OTP and choose a strong new password.'}
                </p>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                <Sparkles className="h-3 w-3" /> Encrypted
              </span>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 space-y-1">
                <div>{notice}</div>
                {devOtpHint && (
                  <div className="font-mono-code text-[11px] bg-white/80 inline-block px-2 py-0.5 rounded border border-emerald-200">
                    Dev OTP Code: <strong>{devOtpHint}</strong>
                  </div>
                )}
              </div>
            )}

            {/* Mode 1: Password Login */}
            {mode === 'password' && (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Clinic Specialty (Locked on First Setup)
                  </label>
                  <select
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value as SpecialtyId)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
                  >
                    {(Object.keys(SPECIALTIES) as SpecialtyId[]).map((key) => (
                      <option key={key} value={key}>
                        {SPECIALTIES[key].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setNotice(null);
                        setMode('forgot_request');
                      }}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-10 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Specialty selector */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Clinic Specialty Context
                  </label>
                  <select
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value as SpecialtyId)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-emerald-500 focus:outline-none"
                  >
                    {(Object.keys(SPECIALTIES) as SpecialtyId[]).map((key) => (
                      <option key={key} value={key}>
                        {SPECIALTIES[key].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                    <span>Remember me for 30 days</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setMode('otp_request');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>Sign in with OTP</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white font-medium text-sm py-3 px-4 transition-all shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <span>{isLoading ? 'Verifying Credentials...' : 'Sign In Securely'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* Mode 2: Request OTP */}
            {mode === 'otp_request' && (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Registered Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm py-3 px-4 transition cursor-pointer disabled:opacity-60"
                >
                  <span>{isLoading ? 'Sending OTP...' : 'Send 6-Digit OTP'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMode('password')}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to password login
                </button>
              </form>
            )}

            {/* Mode 3: Verify OTP / 2FA */}
            {mode === 'otp_verify' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    6-Digit Verification Code
                  </label>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3.5 py-2.5 text-base tracking-[0.35em] font-mono-code text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isLoading || otpCode.length !== 6}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm py-3 px-4 transition cursor-pointer disabled:opacity-60"
                >
                  <span>{isLoading ? 'Verifying Code...' : 'Verify & Continue'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDevOtpHint(null);
                    setMode('password');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
                </button>
              </form>
            )}

            {/* Mode 4: Forgot Password Request */}
            {mode === 'forgot_request' && (
              <form onSubmit={handleForgotRequest} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Account Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm py-3 px-4 transition cursor-pointer disabled:opacity-60"
                >
                  <span>{isLoading ? 'Sending Recovery Code...' : 'Send Reset OTP'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMode('password')}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
                </button>
              </form>
            )}

            {/* Mode 5: Reset Password with OTP */}
            {mode === 'forgot_reset' && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    6-Digit Reset OTP
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-base tracking-[0.35em] font-mono-code text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    New Password (min 8 characters)
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading || otpCode.length !== 6}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm py-3 px-4 transition cursor-pointer disabled:opacity-60"
                >
                  <span>{isLoading ? 'Updating Password...' : 'Reset Password'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
