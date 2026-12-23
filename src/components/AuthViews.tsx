import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, KeyRound, ShieldCheck, UserCheck, X } from 'lucide-react';
import { api, setAuthToken } from '../api/client';
import { TripSphereLogo } from './Navbar';
import type { AdminBootstrapStatus, AppView, User } from '../types';

interface AuthViewsProps {
  mode: 'login' | 'register' | 'admin-login';
  onAuthenticated: (user: User, nextView?: AppView) => void;
  onNavigate: (view: AppView) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.51 5.51 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.21 7.21 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.35.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

export const AuthViews: React.FC<AuthViewsProps> = ({
  mode,
  onAuthenticated,
  onNavigate,
  onNotify,
}) => {
  const isAdminPortal = mode === 'admin-login';
  const [tab, setTab] = useState<'login' | 'register' | 'reset' | 'admin-claim'>(
    mode === 'admin-login' ? 'login' : mode
  );
  const [adminStatus, setAdminStatus] = useState<AdminBootstrapStatus | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  // Register / Admin Claim fields
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [bootstrapPasscode, setBootstrapPasscode] = useState('');

  // Reset fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetInfo, setResetInfo] = useState('');

  // Google Sign-In Account Picker Modal
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleCustomName, setGoogleCustomName] = useState('');
  const [googleCustomEmail, setGoogleCustomEmail] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    if (mode === 'admin-login') {
      setTab(adminStatus?.bootstrap_open ? 'admin-claim' : 'login');
    } else {
      setTab(mode);
    }
  }, [mode, adminStatus?.bootstrap_open]);

  useEffect(() => {
    api
      .getAdminBootstrapStatus()
      .then((status) => {
        setAdminStatus(status);
        if (mode === 'admin-login' && status.bootstrap_open) {
          setTab('admin-claim');
        }
      })
      .catch(() => {});
  }, [mode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.login({ email: loginEmail, password: loginPassword, remember_me: rememberMe });
      if (isAdminPortal && res.user.role !== 'admin') {
        setError('This account belongs to a Customer. Please use the Customer Login page or sign in with an Administrator account.');
        return;
      }
      setAuthToken(res.access_token);
      onNotify('success', `Signed in as ${res.user.full_name} (${res.user.role}).`);
      onAuthenticated(res.user, res.user.role === 'admin' ? 'admin' : 'dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAccountSelect = async (email: string, name: string) => {
    setError('');
    setSubmitting(true);
    try {
      const res = await api.googleLogin({
        email,
        full_name: name,
        portal: isAdminPortal ? 'admin' : 'customer',
      });
      setAuthToken(res.access_token);
      setGoogleModalOpen(false);
      onNotify(
        'success',
        `Authenticated via Google Sign-In (${res.oauth_mode || 'DEMO'}) as ${res.user.full_name}.`
      );
      onAuthenticated(res.user, res.user.role === 'admin' ? 'admin' : 'dashboard');
    } catch (err) {
      setGoogleModalOpen(false);
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (regPassword !== confirmPassword) {
      setError('Password and confirm password must match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.register({
        full_name: fullName,
        email: regEmail,
        mobile_number: mobile,
        password: regPassword,
        confirm_password: confirmPassword,
      });
      setAuthToken(res.access_token);
      onNotify('success', 'Traveler account created and signed in.');
      onAuthenticated(res.user, 'dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (regPassword !== confirmPassword) {
      setError('Password and confirm password must match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.bootstrapAdmin({
        full_name: fullName,
        email: regEmail,
        mobile_number: mobile,
        password: regPassword,
        confirm_password: confirmPassword,
        bootstrap_passcode: bootstrapPasscode,
      });
      setAuthToken(res.access_token);
      onNotify('success', 'Administrator account claimed and opened.');
      onAuthenticated(res.user, 'admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim administrator account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetInfo('');
    setSubmitting(true);
    try {
      const res = await api.requestPasswordReset(resetEmail);
      setResetInfo(res.message);
      if (res.sandbox_reset_token) {
        setResetToken(res.sandbox_reset_token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate reset token.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.confirmPasswordReset({
        email: resetEmail,
        reset_token: resetToken,
        new_password: newPassword,
      });
      onNotify('success', res.message);
      setTab('login');
      setLoginEmail(resetEmail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12"
    >
      {/* Portal Switcher Banner: Clearly separates Customer Portal vs Administrator Portal */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
            {isAdminPortal ? 'Dedicated Administrator Access' : 'Traveler Account Portal'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
            {isAdminPortal
              ? 'TripSphere Administrator Portal'
              : tab === 'register'
              ? 'Create Your TripSphere Traveler Account'
              : tab === 'reset'
              ? 'Reset Traveler Password'
              : 'Traveler Sign In'}
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className={`px-3.5 py-2 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              !isAdminPortal
                ? 'bg-white dark:bg-slate-900 text-[#0A2558] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Customer Login
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin-login')}
            className={`px-3.5 py-2 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              isAdminPortal
                ? 'bg-[#0A2558] dark:bg-orange-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Administrator Portal
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Role Context Brand Card */}
        <div
          className={`lg:col-span-5 rounded-2xl p-6 sm:p-8 border flex flex-col justify-between space-y-6 ${
            isAdminPortal
              ? 'bg-gradient-to-br from-[#07193D] via-[#0A2558] to-slate-950 text-white border-slate-800 shadow-lg shadow-slate-950/25'
              : 'bg-gradient-to-br from-[#0A2558] via-[#12377A] to-[#0C2B63] text-white border-blue-900/40 shadow-lg shadow-blue-950/20'
          }`}
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <TripSphereLogo className="h-12 w-auto" />
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isAdminPortal ? 'bg-orange-500 text-white' : 'bg-white/15 text-orange-300'
                }`}
              >
                {isAdminPortal ? <ShieldCheck className="w-5 h-5" /> : <UserCheck className="w-5 h-5" />}
              </div>
            </div>

            <div>
              <h2 className="text-xl font-display font-bold text-white tracking-tight">
                {isAdminPortal ? 'Isolated Administrator Controls' : 'Search · Compare · Book · Travel'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-blue-100/90">
                {isAdminPortal
                  ? 'Administrator sessions unlock Chart.js revenue analytics, user suspension controls, booking ledgers, DEMO schedule creation, provider API key health, and full security audit trails.'
                  : 'Sign in with email & password or Continue with Google to lock bus seats, verify sandbox payments, track refunds, and download Python-generated PDF e-tickets.'}
              </p>
            </div>

            <ul className="space-y-2.5 text-xs pt-4 border-t border-white/15 text-blue-100/85">
              <li>· Server-side scrypt password hashing &amp; HS256 JWT bearer sessions</li>
              <li>· Strict Customer vs. Administrator RBAC separation on every API route</li>
              <li>· Google Sign-In ready (Demo OAuth mode active until GOOGLE_OAUTH_CLIENT_ID is set)</li>
            </ul>
          </div>

          {!isAdminPortal ? (
            <button
              type="button"
              onClick={() => onNavigate('admin-login')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-300 hover:text-orange-200 cursor-pointer pt-2"
            >
              Switch to Administrator Portal
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-300 hover:text-orange-200 cursor-pointer pt-2"
            >
              Return to Customer Login
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right Form Card */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
          {/* Sub-tabs per portal */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg mb-6 w-fit">
            {!isAdminPortal ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setError('');
                    onNavigate('login');
                  }}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    tab === 'login'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setError('');
                    onNavigate('register');
                  }}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    tab === 'register'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('reset');
                    setError('');
                  }}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    tab === 'reset'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Reset Password
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setError('');
                  }}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    tab === 'login'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Administrator Sign In
                </button>
                {adminStatus?.bootstrap_open && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('admin-claim');
                      setError('');
                    }}
                    className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      tab === 'admin-claim'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    First-Run Admin Setup
                  </button>
                )}
              </>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-800 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Google Login Option on Sign In & Register */}
          {(tab === 'login' || tab === 'register') && (
            <div className="mb-6">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setGoogleModalOpen(true)}
                className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <GoogleMark />
                <span>
                  {isAdminPortal
                    ? 'Sign in with Administrator Google Account'
                    : tab === 'register'
                    ? 'Sign up with Google'
                    : 'Continue with Google'}
                </span>
              </button>
              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white dark:bg-slate-900 px-3 text-slate-500">
                    or continue with email and password
                  </span>
                </div>
              </div>
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  {isAdminPortal ? 'Administrator Email' : 'Email Address'}
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder={isAdminPortal ? 'admin@tripsphere.travel' : 'traveler@example.com'}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  Remember me
                </label>
                {!isAdminPortal && (
                  <button
                    type="button"
                    onClick={() => setTab('reset')}
                    className="text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting ? 'Authenticating...' : isAdminPortal ? 'Sign In to Admin Console' : 'Sign In'}
              </button>
            </form>
          )}

          {(tab === 'register' || tab === 'admin-claim') && (
            <form
              onSubmit={tab === 'admin-claim' ? handleAdminBootstrap : handleRegister}
              className="space-y-4"
            >
              {tab === 'admin-claim' && (
                <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-950 dark:text-amber-200">
                  No Administrator account has been claimed yet. Choose your Administrator email and strong password
                  below—once created, this one-time claim locks permanently.
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Full Name
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={tab === 'admin-claim' ? 'Operations Admin' : 'Rishik Sirikonda'}
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Mobile Number
                  </label>
                  <input
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder={tab === 'admin-claim' ? 'admin@tripsphere.travel' : 'you@gmail.com'}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {tab === 'admin-claim' && adminStatus?.passcode_configured && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Administrator Bootstrap Passcode
                  </label>
                  <input
                    type="password"
                    required
                    value={bootstrapPasscode}
                    onChange={(e) => setBootstrapPasscode(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Saving...'
                  : tab === 'admin-claim'
                  ? 'Claim Administrator Account'
                  : 'Create Traveler Account'}
              </button>
            </form>
          )}

          {tab === 'reset' && (
            <div className="space-y-6">
              <form onSubmit={handleRequestReset} className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <KeyRound className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span>Step 1: Request Time-Limited Reset Token</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="Account email address"
                    className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 h-10 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    Generate Token
                  </button>
                </div>
                {resetInfo && <p className="text-xs text-emerald-700 dark:text-emerald-400">{resetInfo}</p>}
              </form>

              <form
                onSubmit={handleConfirmReset}
                className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3"
              >
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Step 2: Apply Token &amp; Set New Password
                </p>
                <input
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Reset token"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
                >
                  Update Password
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Google OAuth Account Picker Modal (Demo OAuth Mode until live GOOGLE_OAUTH_CLIENT_ID is supplied) */}
      {googleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <GoogleMark />
                <div>
                  <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                    Choose a Google Account
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Demo OAuth Mode · Persisted in TripSphere Python SQLite DB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGoogleModalOpen(false)}
                aria-label="Close Google sign-in modal"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isAdminPortal && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Quick Demo Google Accounts
                </p>
                {[
                  { name: 'Rishik Sirikonda', email: 'rishiksirikonda31@gmail.com' },
                  { name: 'Priya Menon', email: 'priya.menon.demo@gmail.com' },
                ].map((acct) => (
                  <button
                    key={acct.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleGoogleAccountSelect(acct.email, acct.name)}
                    className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-600 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full bg-blue-700 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {acct.name[0]}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{acct.name}</p>
                      <p className="text-xs text-slate-500 truncate">{acct.email}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!googleCustomEmail.trim()) return;
                void handleGoogleAccountSelect(
                  googleCustomEmail.trim(),
                  googleCustomName.trim() || googleCustomEmail.split('@')[0]
                );
              }}
              className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
            >
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isAdminPortal ? 'Enter Registered Administrator Google Email' : 'Or sign in with another Google email'}
              </p>
              {!isAdminPortal && (
                <input
                  value={googleCustomName}
                  onChange={(e) => setGoogleCustomName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              )}
              <input
                type="email"
                required
                value={googleCustomEmail}
                onChange={(e) => setGoogleCustomEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
              >
                Continue with Google Account
              </button>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
};
