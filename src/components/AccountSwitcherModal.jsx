import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function AccountAvatar({ account, size = 'md' }) {
  const sizeCls = size === 'sm' ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-sm';
  const initial = (account?.name || account?.email || 'U').trim().charAt(0).toUpperCase();

  if (account?.photoURL) {
    return (
      <img
        src={account.photoURL}
        alt={account.name || 'Account avatar'}
        referrerPolicy="no-referrer"
        className={`${sizeCls} rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeCls} rounded-full bg-gradient-to-br from-[#ff6a2b] to-[#9333ea] text-white font-bold flex items-center justify-center shrink-0`}
    >
      {initial}
    </div>
  );
}

export default function AccountSwitcherModal({
  isOpen,
  initialMode = 'switch',
  onClose,
}) {
  const {
    savedAccounts,
    accountSwitchLoading,
    addAccountWithEmail,
    addAccountWithGoogle,
    switchAccount,
    removeAccount,
  } = useAuth();

  const [mode, setMode] = useState(initialMode);
  const [reauthSlotId, setReauthSlotId] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmRemoveSlotId, setConfirmRemoveSlotId] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setReauthSlotId(null);
    setEmail('');
    setPassword('');
    setError('');
    setConfirmRemoveSlotId(null);
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting && !accountSwitchLoading) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, submitting, accountSwitchLoading, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSwitch = async (acc) => {
    if (submitting || accountSwitchLoading) return;
    if (acc.isActive) {
      onClose();
      return;
    }
    if (!acc.sessionValid) {
      setReauthSlotId(acc.slotId);
      setEmail(acc.email || '');
      setPassword('');
      setError('This session expired. Sign in again to restore it.');
      setMode('add');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await switchAccount(acc.slotId);
      onClose();
    } catch (err) {
      setError(err?.message || 'Unable to switch account.');
      if (/expired/i.test(err?.message || '')) {
        setReauthSlotId(acc.slotId);
        setEmail(acc.email || '');
        setMode('add');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (acc) => {
    if (submitting || accountSwitchLoading) return;
    if (acc.isActive && confirmRemoveSlotId !== acc.slotId) {
      setConfirmRemoveSlotId(acc.slotId);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await removeAccount(acc.slotId);
      setConfirmRemoveSlotId(null);
      if (savedAccounts.length <= 1 && acc.isActive) {
        onClose();
      }
    } catch (err) {
      setError(err?.message || 'Unable to remove account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddEmail = async (e) => {
    e.preventDefault();
    if (submitting || accountSwitchLoading) return;
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      await addAccountWithEmail(email.trim(), password, remember, reauthSlotId);
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to add account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddGoogle = async () => {
    if (submitting || accountSwitchLoading) return;
    setError('');
    setSubmitting(true);
    try {
      await addAccountWithGoogle(reauthSlotId);
      onClose();
    } catch (err) {
      setError(err?.message || 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || accountSwitchLoading;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-switcher-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-[0_24px_60px_rgba(15,23,42,0.28)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200/70 dark:border-orange-800/60 flex items-center justify-center text-[#F4511E] shrink-0">
              {mode === 'add' ? <UserPlus className="w-4 h-4" /> : <Users className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2
                id="account-switcher-title"
                className="font-serif font-bold text-lg text-slate-900 dark:text-white leading-tight truncate"
              >
                {mode === 'add'
                  ? reauthSlotId
                    ? 'Restore Account Session'
                    : 'Add Another Account'
                  : 'Switch Account'}
              </h2>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
                {mode === 'add'
                  ? 'Your current account stays signed in'
                  : `${savedAccounts.length} ${savedAccounts.length === 1 ? 'account' : 'accounts'} on this device`}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close account modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {mode === 'switch' ? (
            <>
              <ul className="space-y-2">
                {savedAccounts.map((acc) => {
                  const isConfirming = confirmRemoveSlotId === acc.slotId;
                  return (
                    <li
                      key={acc.slotId}
                      className={`rounded-2xl border p-3 transition-all ${
                        acc.isActive
                          ? 'border-[#F4511E]/50 bg-orange-50/50 dark:bg-orange-950/20'
                          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSwitch(acc)}
                          className="flex-1 flex items-center gap-3 min-w-0 text-left"
                        >
                          <AccountAvatar account={acc} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {acc.name}
                              </p>
                              {acc.isActive && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#F4511E] text-white px-2 py-0.5 text-[10px] font-bold shrink-0">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>Active</span>
                                </span>
                              )}
                              {!acc.isActive && !acc.sessionValid && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[10px] font-semibold shrink-0">
                                  <RefreshCw className="w-2.5 h-2.5" />
                                  <span>Expired</span>
                                </span>
                              )}
                            </div>
                            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
                              {acc.email}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRemove(acc)}
                          aria-label={`Remove ${acc.email || acc.name}`}
                          title="Remove from switcher (does not delete account or files)"
                          className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {isConfirming && (
                        <div className="mt-2.5 pt-2.5 border-t border-orange-200/70 dark:border-orange-900/50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-600 dark:text-slate-300">
                            Sign out of active account? Cloud files stay safe.
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmRemoveSlotId(null)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRemove(acc)}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold"
                            >
                              Confirm Remove
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setReauthSlotId(null);
                  setEmail('');
                  setPassword('');
                  setMode('add');
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:brightness-105 text-white text-sm font-semibold px-4 py-2.5 shadow-[0_6px_18px_rgba(244,81,30,0.28)] transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Add Another Account</span>
              </button>
            </>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                disabled={busy}
                onClick={handleAddGoogle}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-800 dark:text-slate-100 text-sm font-semibold px-4 py-2.5 shadow-xs transition-all disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
                <span className="bg-white dark:bg-slate-900 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  or email
                </span>
                <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
              </div>

              <form onSubmit={handleAddEmail} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      disabled={busy}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#F4511E]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      required
                      disabled={busy}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-9 pr-9 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#F4511E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    disabled={busy}
                    className="accent-[#F4511E] rounded"
                  />
                  <span>Keep this account signed in</span>
                </label>

                <div className="flex gap-2.5 pt-1">
                  {savedAccounts.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setError('');
                        setReauthSlotId(null);
                        setMode('switch');
                      }}
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold px-4 py-2.5"
                    >
                      Back
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:brightness-105 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 shadow-xs"
                  >
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{reauthSlotId ? 'Restore Session' : 'Sign In & Add'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
