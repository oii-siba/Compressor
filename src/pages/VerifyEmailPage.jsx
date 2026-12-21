import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  MailCheck,
  RefreshCw,
  LogOut,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import { useAuth } from '../context/AuthContext';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading, resendVerification, refreshUserStatus, verifyActionCode, logout } =
    useAuth();

  const oobCode = searchParams.get('oobCode') || '';
  const mode = searchParams.get('mode') || '';

  const [actionState, setActionState] = useState(oobCode ? 'verifying' : 'idle'); // idle | verifying | success | error
  const [statusMessage, setStatusMessage] = useState(
    () => location.state?.verificationMessage || ''
  );
  const [statusError, setStatusError] = useState(
    () => Boolean(location.state?.verificationMessage && location.state?.verificationSent === false)
  );
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);

  // Handle Firebase email verification action link (?mode=verifyEmail&oobCode=...)
  useEffect(() => {
    if (!oobCode) return;
    if (mode && mode !== 'verifyEmail') {
      setActionState('error');
      setStatusError(true);
      setStatusMessage('Unsupported verification link mode.');
      return;
    }

    let active = true;
    setActionState('verifying');
    verifyActionCode(oobCode)
      .then(() => {
        if (!active) return;
        setActionState('success');
        setStatusError(false);
        setStatusMessage('Your email address has been verified by Firebase!');
      })
      .catch((err) => {
        if (!active) return;
        setActionState('error');
        setStatusError(true);
        setStatusMessage(
          err?.message || 'This verification link is invalid or has expired.'
        );
      });

    return () => {
      active = false;
    };
  }, [oobCode, mode]);

  // Auto-check verification when returning from Firebase hosted verification page
  useEffect(() => {
    if (oobCode || !user) return;
    if (user.emailVerified) {
      navigate('/dashboard', { replace: true });
      return;
    }
    refreshUserStatus().catch(() => {});
  }, [oobCode, user?.uid, user?.emailVerified]);

  const handleResend = async () => {
    if (resending) return;
    setResending(true);
    setStatusError(false);
    setStatusMessage('');
    try {
      const res = await resendVerification();
      setStatusError(false);
      setStatusMessage(
        res?.message ||
          'Verification email sent successfully. Please check your inbox and Spam folder.'
      );
      if (res?.alreadyVerified) {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setStatusError(true);
      setStatusMessage(err?.message || 'Unable to send verification email. Please try again later.');
    } finally {
      setResending(false);
    }
  };

  const handleCheckVerified = async () => {
    if (checking) return;
    setChecking(true);
    setStatusError(false);
    try {
      const isVerified = await refreshUserStatus();
      if (isVerified) {
        setActionState('success');
        setStatusMessage('Email verified! Redirecting to your dashboard...');
        setTimeout(() => navigate('/dashboard', { replace: true }), 500);
      } else {
        setStatusError(true);
        setStatusMessage(
          'Your email is still unverified. Please click the verification link in your inbox, then check again.'
        );
      }
    } catch (err) {
      setStatusError(true);
      setStatusMessage(err?.message || 'Unable to refresh verification status.');
    } finally {
      setChecking(false);
    }
  };

  if (loading && !oobCode) {
    return (
      <PageShell>
        <div className="flex-1 flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-[#f24e1e]" />
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="max-w-[540px] w-full mx-auto px-4 py-12">
        <div className="bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 rounded-[20px] p-3.5">
          <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-7 sm:p-9 text-center space-y-4">
            {actionState === 'verifying' ? (
              <>
                <Loader2 className="w-10 h-10 text-[#F4511E] animate-spin mx-auto" />
                <h1 className="font-serif font-bold text-2xl text-slate-900 dark:text-white">
                  Verifying Email
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Confirming your Firebase verification link...
                </p>
              </>
            ) : actionState === 'success' || user?.emailVerified ? (
              <>
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h1 className="font-serif font-bold text-2xl text-slate-900 dark:text-white">
                  Email Verified
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {statusMessage || 'Your email address is verified. You now have full access.'}
                </p>
                <Link
                  to={user ? '/dashboard' : '/login'}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] text-white text-sm font-semibold px-5 py-2.5 shadow-sm"
                >
                  <span>{user ? 'Go to Dashboard' : 'Sign In'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            ) : actionState === 'error' ? (
              <>
                <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <h1 className="font-serif font-bold text-2xl text-slate-900 dark:text-white">
                  Verification Link Invalid or Expired
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">{statusMessage}</p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  {user && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={handleResend}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] text-white text-sm font-semibold px-5 py-2.5 shadow-sm disabled:opacity-60"
                    >
                      {resending ? <Loader2 className="w-4 h-4 animate-spin" /> : <MailCheck className="w-4 h-4" />}
                      <span>{resending ? 'Sending...' : 'Resend Verification'}</span>
                    </button>
                  )}
                  <Link
                    to={user ? '/dashboard' : '/login'}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold px-5 py-2.5"
                  >
                    <span>{user ? 'Back to Dashboard' : 'Back to Sign In'}</span>
                  </Link>
                </div>
              </>
            ) : user ? (
              <>
                <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#F4511E] flex items-center justify-center mx-auto">
                  <MailCheck className="w-6 h-6" />
                </div>
                <h1 className="font-serif font-bold text-2xl text-slate-900 dark:text-white">
                  Verify Your Email Address
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  We sent a Firebase verification link to{' '}
                  <strong className="text-slate-900 dark:text-white">{user.email}</strong>. Please
                  verify your email before accessing your Compressor dashboard and protected tools.
                </p>

                {statusMessage && (
                  <div
                    className={`rounded-xl px-4 py-2.5 text-xs font-medium border ${
                      statusError
                        ? 'bg-red-50 border-red-200 text-red-700'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                  >
                    {statusMessage}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={checking}
                    onClick={handleCheckVerified}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] text-white text-sm font-semibold px-5 py-2.5 shadow-sm disabled:opacity-60"
                  >
                    {checking ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    <span>{checking ? 'Checking...' : "I've Verified — Check Status"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResend}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-800 dark:text-slate-100 text-sm font-semibold px-5 py-2.5 disabled:opacity-60"
                  >
                    {resending ? <Loader2 className="w-4 h-4 animate-spin" /> : <MailCheck className="w-4 h-4 text-[#F4511E]" />}
                    <span>{resending ? 'Sending...' : 'Resend Verification'}</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                  <span>Check your Spam folder if you don&apos;t see the email.</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      navigate('/login', { replace: true });
                    }}
                    className="inline-flex items-center gap-1 text-red-600 font-semibold hover:underline"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                  <MailCheck className="w-6 h-6" />
                </div>
                <h1 className="font-serif font-bold text-2xl text-slate-900 dark:text-white">
                  Email Verification
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Sign in to check your email verification status or resend a verification link.
                </p>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] text-white text-sm font-semibold px-5 py-2.5 shadow-sm"
                >
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
