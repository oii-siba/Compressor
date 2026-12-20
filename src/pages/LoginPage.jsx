import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, LogIn, Mail } from 'lucide-react';
import PageShell from '../components/PageShell';
import NeumorphicLock3D from '../components/NeumorphicLock3D';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const {
    login,
    loginWithGoogle,
    isFirebaseConfigured,
    authRedirectError,
    pendingGoogleLink,
    linkPendingGoogleWithPassword,
    clearPendingGoogleLink,
    setHoldAuthRedirect,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = location.state?.from;
  const intendedPath =
    rawFrom && !['/login', '/signup', '/verify-email', '/forgot-password'].includes(rawFrom)
      ? rawFrom
      : '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [lockStatus, setLockStatus] = useState('idle');
  const [shakeKey, setShakeKey] = useState(0);

  const unlockTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (unlockTimerRef.current) {
        clearTimeout(unlockTimerRef.current);
      }
      setHoldAuthRedirect(false);
    };
  }, [setHoldAuthRedirect]);

  useEffect(() => {
    if (authRedirectError) {
      setLockStatus('error');
      setShakeKey((prev) => prev + 1);
    }
  }, [authRedirectError]);

  const triggerErrorState = (message) => {
    setError(message);
    setLockStatus('error');
    setShakeKey((prev) => prev + 1);
    setHoldAuthRedirect(false);
  };

  const playUnlockThenNavigate = (destination) => {
    setLockStatus('unlocked');
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delayMs = prefersReducedMotion ? 150 : 1250;

    unlockTimerRef.current = setTimeout(() => {
      if (import.meta.env.DEV) {
        console.info('[AuthDiag] LoginPage navigating post-auth to:', destination);
      }
      setHoldAuthRedirect(false);
      navigate(destination, { replace: true });
    }, delayMs);
  };

  useEffect(() => {
    if (pendingGoogleLink?.email && !email) {
      setEmail(pendingGoogleLink.email);
    }
  }, [pendingGoogleLink, email]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || lockStatus === 'unlocked') return;
    setError('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      triggerErrorState('Please enter a valid email address.');
      return;
    }
    if (!password) {
      triggerErrorState('Please enter your password.');
      return;
    }

    setLoading(true);
    setLockStatus('loading');
    setHoldAuthRedirect(true);

    try {
      if (pendingGoogleLink) {
        await linkPendingGoogleWithPassword(email, password);
        playUnlockThenNavigate(intendedPath);
        return;
      }
      const loggedInUser = await login(email, password, remember);
      const destination = loggedInUser?.emailVerified ? intendedPath : '/verify-email';
      playUnlockThenNavigate(destination);
    } catch (err) {
      triggerErrorState(err.message || 'Sign in failed.');
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    if (loading || lockStatus === 'unlocked') return;
    const loginPromise = loginWithGoogle();
    setError('');
    setLoading(true);
    setLockStatus('loading');
    setHoldAuthRedirect(true);

    try {
      const res = await loginPromise;
      if (import.meta.env.DEV) {
        console.info('[AuthDiag] LoginPage handleGoogle result:', {
          redirected: Boolean(res?.redirected),
          hasUser: Boolean(res?.uid),
          intendedPath,
        });
      }
      if (res?.redirected) {
        setHoldAuthRedirect(false);
        return;
      }
      if (res) {
        playUnlockThenNavigate(intendedPath);
      } else {
        setHoldAuthRedirect(false);
        setLockStatus('idle');
        setLoading(false);
      }
    } catch (err) {
      triggerErrorState(err.message || 'Google Sign In failed.');
      setLoading(false);
    }
  };

  const isBusy = loading || lockStatus === 'unlocked';

  return (
    <PageShell>
      <div className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-4xl neu-card p-4 sm:p-7 md:p-9">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-9 items-center">
            {/* Left Column: 3D Neumorphic Lock Stage */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center">
              <div className="w-full rounded-[24px] bg-[#eef2f8] dark:bg-slate-900/90 p-5 sm:p-7 shadow-[inset_6px_6px_14px_rgba(163,177,198,0.45),inset_-6px_-6px_14px_rgba(255,255,255,0.85)] dark:shadow-[inset_6px_6px_14px_rgba(0,0,0,0.5),inset_-4px_-4px_12px_rgba(255,255,255,0.03)] flex flex-col items-center justify-center relative overflow-hidden">
                <div
                  className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full opacity-25 blur-2xl"
                  style={{
                    background:
                      lockStatus === 'unlocked'
                        ? 'radial-gradient(circle, #22c55e 0%, transparent 70%)'
                        : 'radial-gradient(circle, #FF6D00 0%, transparent 70%)',
                  }}
                />
                <NeumorphicLock3D status={lockStatus} shakeKey={shakeKey} />
              </div>
            </div>

            {/* Right Column: Neumorphic Login Form */}
            <div className="lg:col-span-7">
              <div className="mb-6">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff1eb] dark:bg-orange-950/50 border border-[#ffd8c7] dark:border-orange-900/60 px-3 py-1 text-[10px] font-bold tracking-[0.16em] uppercase text-[#F4511E]">
                  AUTHENTICATION
                </span>
                <h1 className="mt-3 font-serif text-3xl sm:text-[34px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                  Welcome back
                </h1>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Sign in to continue to Compressor.
                </p>
              </div>

              {!isFirebaseConfigured && (
                <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800">
                  Firebase credentials are not configured in <code>.env</code> yet. Copy{' '}
                  <code>.env.example</code> to <code>.env</code> and add your Firebase Web App keys.
                </div>
              )}

              {(error || authRedirectError) && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-300 space-y-1.5"
                >
                  <p>{error || authRedirectError}</p>
                  {pendingGoogleLink && (
                    <div className="pt-1 text-[11px] text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Enter your existing password below and click Sign In to verify ownership and link Google
                        {pendingGoogleLink.email ? ` to ${pendingGoogleLink.email}` : ''}.
                      </span>
                      <button
                        type="button"
                        onClick={clearPendingGoogleLink}
                        className="underline font-semibold hover:opacity-80"
                      >
                        Cancel linking
                      </button>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={isBusy}
                      placeholder="you@example.com"
                      className="neu-input w-full pl-10 pr-4 py-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isBusy}
                      placeholder="Enter your password"
                      className="neu-input w-full pl-10 pr-11 py-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#F4511E] transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-0.5">
                  <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      disabled={isBusy}
                      className="accent-[#F4511E] rounded"
                    />
                    <span>Remember me</span>
                  </label>
                  <Link
                    to="/forgot-password"
                    className="font-semibold text-[#F4511E] hover:text-[#d93d0e] transition-colors"
                  >
                    Forgot password?
                  </Link>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FF6D00] to-[#F4511E] text-white text-sm font-semibold shadow-[0_10px_24px_rgba(244,81,30,0.34)] hover:shadow-[0_12px_28px_rgba(244,81,30,0.44)] hover:brightness-[1.03] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-65 cursor-pointer"
                >
                  {loading && lockStatus !== 'unlocked' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  <span>
                    {lockStatus === 'unlocked'
                      ? 'Authentication Successful'
                      : loading
                        ? 'Verifying...'
                        : 'Sign In'}
                  </span>
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  or
                </span>
                <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={isBusy}
                className="neu-btn-secondary w-full py-2.5 px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.6 2.6 12 2.6 6.8 2.6 2.6 6.8 2.6 12s4.2 9.4 9.4 9.4c5.4 0 9-3.8 9-9.1 0-.6-.1-1.1-.2-1.6H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.7 7.4l3.2 2.3C7.7 7.8 9.7 6.4 12 6.4c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.6 2.6 12 2.6 8.3 2.6 5.2 4.7 3.7 7.4z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.4c2.5 0 4.6-.8 6.1-2.3l-2.8-2.3c-.8.5-1.8.9-3.3.9-2.5 0-4.7-1.7-5.5-4l-3.2 2.5C4.8 19.2 8.1 21.4 12 21.4z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.4-2.1 3l2.8 2.3c1.6-1.5 2.9-3.8 2.9-7.6z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Don&apos;t have an account?{' '}
                <Link
                  to="/signup"
                  className="font-semibold text-[#F4511E] hover:text-[#d93d0e] transition-colors"
                >
                  Get Started
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
