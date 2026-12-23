import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function triggerFileDownload(url, fileName) {
  if (!url) return false;
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || 'processed-file';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

export function useDownloadGate(user, onExpired) {
  const [pendingDownload, setPendingDownload] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const requestDownload = useCallback(
    (url, fileName, extraItems = null) => {
      const items = extraItems?.length
        ? extraItems.filter((item) => Boolean(item?.url))
        : url
          ? [{ url, fileName }]
          : [];

      if (items.length === 0) {
        onExpired?.('Your temporary processed file expired. Please process the file again.');
        return;
      }

      if (!user) {
        setPendingDownload({
          items,
          fileName: fileName || items[0]?.fileName || 'Processed file',
        });
        setAuthModalOpen(true);
        return;
      }

      items.forEach((item) => {
        const ok = triggerFileDownload(item.url, item.fileName);
        if (!ok) {
          onExpired?.('Your temporary processed file expired. Please process the file again.');
        }
      });
    },
    [user, onExpired]
  );

  const resumePendingDownload = useCallback(
    (saveToCloud = true, authUser = null) => {
      setAuthModalOpen(false);
      if (!pendingDownload?.items?.length) {
        onExpired?.('Your temporary processed file expired. Please process the file again.');
        setPendingDownload(null);
        return null;
      }
      const items = pendingDownload.items;
      setPendingDownload(null);
      items.forEach((item) => {
        const ok = triggerFileDownload(item.url, item.fileName);
        if (!ok) {
          onExpired?.('Your temporary processed file expired. Please process the file again.');
        }
      });
      return { saveToCloud, authUser, items };
    },
    [pendingDownload, onExpired]
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  return {
    pendingDownload,
    authModalOpen,
    requestDownload,
    resumePendingDownload,
    closeAuthModal,
  };
}

export default function DownloadAuthModal({
  isOpen,
  pendingDownload,
  onClose,
  onAuthenticated,
}) {
  const { login, register, loginWithGoogle, isFirebaseConfigured } = useAuth();

  const [mode, setMode] = useState('prompt'); // 'prompt' | 'login' | 'signup'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saveToCloud, setSaveToCloud] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setMode('prompt');
      setError('');
      setLoading(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined' || typeof window === 'undefined') {
      return undefined;
    }

    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyStyles = {
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    };

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyStyles.overflow;
      body.style.position = prevBodyStyles.position;
      body.style.top = prevBodyStyles.top;
      body.style.left = prevBodyStyles.left;
      body.style.right = prevBodyStyles.right;
      body.style.width = prevBodyStyles.width;
      window.scrollTo({ top: scrollY, behavior: 'instant' in window ? 'instant' : 'auto' });
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const displayName = pendingDownload?.fileName || 'Processed file';

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');

    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password || (mode === 'signup' && password.length < 6)) {
      setError(
        mode === 'signup'
          ? 'Password must be at least 6 characters.'
          : 'Please enter your password.'
      );
      return;
    }

    setLoading(true);
    try {
      let authUser = null;
      if (mode === 'signup') {
        const regResult = await register(name.trim(), email, password);
        authUser = regResult?.user || regResult;
      } else {
        authUser = await login(email, password, true);
      }
      onAuthenticated?.(saveToCloud, authUser);
    } catch (err) {
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await loginWithGoogle();
      if (res && !res.redirected) {
        onAuthenticated?.(saveToCloud, res);
      }
    } catch (err) {
      setError(err?.message || 'Google Sign In failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overscroll-contain animate-[fadeIn_160ms_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-auth-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[calc(100dvh-32px)] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-orange-200/80 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Orange Gradient Header */}
        <div className="shrink-0 bg-gradient-to-r from-[#FF6D00] to-[#F4511E] px-5 sm:px-6 py-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in prompt"
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold uppercase tracking-wider mb-2.5">
            <Download className="w-3 h-3" />
            <span>Download Ready</span>
          </div>

          <h2
            id="download-auth-title"
            className="font-serif font-bold text-xl sm:text-[22px] leading-snug pr-6"
          >
            Your file is ready! Sign in to download your processed file.
          </h2>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain p-5 sm:p-6 space-y-4">
          {/* Processed File Summary Pill */}
          <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900 px-3.5 py-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                Your file is already processed. Sign in to download it.
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none px-0.5">
            <input
              type="checkbox"
              checked={saveToCloud}
              onChange={(e) => setSaveToCloud(e.target.checked)}
              className="accent-[#F4511E] rounded"
            />
            <span>Save permanently to my cloud history (access from any device)</span>
          </label>

          {!isFirebaseConfigured && mode !== 'prompt' && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800">
              Firebase credentials are not configured in <code>.env</code> yet.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {mode === 'prompt' ? (
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:from-[#ff7b1a] hover:to-[#e03e12] text-white text-sm font-semibold px-4 py-3 shadow-[0_6px_18px_rgba(244,81,30,0.28)] transition-all cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('signup')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold px-4 py-3 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-[#F4511E]" />
                <span>Create Free Account</span>
              </button>

              <div className="relative flex items-center gap-2 py-1">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  or
                </span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>

              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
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
                )}
                <span>Continue with Google</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('prompt');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode(mode === 'login' ? 'signup' : 'login');
                  }}
                  className="text-xs font-semibold text-[#F4511E] hover:underline"
                >
                  {mode === 'login' ? 'Need an account? Create Free Account' : 'Already have an account? Sign In'}
                </button>
              </div>

              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Full name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      disabled={loading}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#F4511E]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    disabled={loading}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#F4511E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                    disabled={loading}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-10 py-2.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#F4511E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#F4511E]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:from-[#ff7b1a] hover:to-[#e03e12] text-white text-sm font-semibold px-4 py-2.5 shadow-md transition-all disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>
                  {loading
                    ? 'Authenticating...'
                    : mode === 'signup'
                      ? 'Create Free Account & Download'
                      : 'Sign In & Download'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
