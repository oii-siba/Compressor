import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Files,
  HardDrive,
  FileArchive,
  ArrowLeftRight,
  Bell,
  MailCheck,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  Crown,
  CheckCircle2,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import RecentFoldersSection from '../components/RecentFoldersSection';
import { useAuth } from '../context/AuthContext';
import { deleteUserOperation, fetchUserOperations } from '../services/firestoreHistory';
import { getCachedOperations } from '../services/userCache';
import { groupOperationsByFolder } from '../utils/folderCategories';
import { formatBytes } from '../utils/compressFile';

export default function DashboardPage() {
  const {
    user,
    userProfile,
    membership,
    membershipLoading,
    membershipLoaded,
    membershipError,
    isPro,
    refreshMembership,
    resendVerification,
    refreshUserStatus,
  } = useAuth();
  const initialCached = useMemo(() => getCachedOperations(user?.uid), [user?.uid]);
  const [operations, setOperations] = useState(() => initialCached || []);
  const [loading, setLoading] = useState(() => !initialCached);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const location = useLocation();
  const [notifOpen, setNotifOpen] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState(() => location.state?.verificationMessage || '');
  const [verifyError, setVerifyError] = useState(
    () => Boolean(location.state?.verificationMessage && location.state?.verificationSent === false)
  );
  const [resending, setResending] = useState(false);
  const notifRef = useRef(null);

  const loadOperations = useCallback(async () => {
    if (!user?.uid) return;
    const hasCache = Boolean(getCachedOperations(user.uid));
    if (!hasCache) setLoading(true);
    setSyncing(true);
    setError('');
    try {
      const rows = await fetchUserOperations(user.uid);
      setOperations(rows);
    } catch (err) {
      if (!hasCache) {
        setError(err.message || 'Unable to load your processing history from Firestore.');
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadOperations();
  }, [loadOperations]);

  useEffect(() => {
    console.info('[AuthDiag] DashboardPage auth state:', {
      hasUser: Boolean(user),
      uid: user?.uid || null,
      emailVerified: Boolean(user?.emailVerified),
      plan: membership?.plan || 'FREE',
      membershipLoaded,
    });
  }, [user?.uid, user?.emailVerified, membership?.plan, membershipLoaded]);

  useEffect(() => {
    if (user?.uid) {
      refreshMembership().catch(() => {});
    }
  }, [user?.uid]);

  useEffect(() => {
    const onOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const stats = useMemo(() => {
    const totalFiles = operations.length;
    const totalSaved = operations.reduce((sum, op) => sum + Math.max(0, op.savedBytes || 0), 0);
    const totalCompressions = operations.filter((op) => op.operationType === 'compress').length;
    const totalConversions = operations.filter((op) => op.operationType === 'convert').length;
    return { totalFiles, totalSaved, totalCompressions, totalConversions };
  }, [operations]);

  const folders = useMemo(() => groupOperationsByFolder(operations), [operations]);

  const handleClearFolder = async (folder) => {
    if (!user?.uid || !folder?.files?.length) return;
    try {
      await Promise.all(
        folder.files.map((item) => deleteUserOperation(user.uid, item.id))
      );
      const removedIds = new Set(folder.files.map((f) => f.id));
      setOperations((prev) => prev.filter((op) => !removedIds.has(op.id)));
    } catch (err) {
      setError(err.message || 'Failed to clear folder history.');
    }
  };

  const notifications = useMemo(() => {
    const list = [];
    if (user && !user.emailVerified) {
      list.push({
        id: 'verify',
        title: 'Verify your email address',
        detail: 'Check your inbox for the Firebase verification link.',
      });
    }
    operations.slice(0, 3).forEach((op) => {
      list.push({
        id: op.id,
        title: `${op.operationType === 'compress' ? 'Compressed' : 'Converted'} ${op.fileName}`,
        detail: `Saved ${formatBytes(op.savedBytes || 0)} • ${op.outputFormat}`,
      });
    });
    return list;
  }, [user, operations]);

  useEffect(() => {
    if (!user || user.emailVerified) return;
    const onFocus = () => {
      refreshUserStatus().catch(() => {});
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user, refreshUserStatus]);

  const handleResendVerification = async () => {
    if (resending) return;
    setResending(true);
    setVerifyMsg('');
    setVerifyError(false);
    try {
      const data = await resendVerification();
      setVerifyMsg(
        data?.message ||
          'Verification email sent successfully. Please check your inbox and Spam folder.'
      );
    } catch (err) {
      setVerifyError(true);
      setVerifyMsg(err.message || 'Email provider temporarily unavailable. Please try again later.');
    } finally {
      setResending(false);
    }
  };

  return (
    <PageShell>
      <div className="max-w-[1060px] w-full mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-6">
        {/* Top Welcome & Profile Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white leading-tight">
                Welcome back, {user?.name}
              </h1>
              {isPro && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-[#FF6D00] to-[#F4511E] text-white shadow-sm">
                  PRO
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
              <span>{user?.email}</span>
              <span>•</span>
              <span
                className={`font-semibold px-2 py-0.5 rounded-full text-[10.5px] ${
                  user?.emailVerified
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {user?.emailVerified ? 'Verified' : 'Unverified'}
              </span>
              {userProfile?.createdAt && (
                <>
                  <span>•</span>
                  <span>Joined {new Date(userProfile.createdAt).toLocaleDateString()}</span>
                </>
              )}
            </div>
          </div>

          {/* Notification Icon + Refresh */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                loadOperations();
                refreshMembership().catch(() => {});
              }}
              disabled={syncing}
              aria-label="Refresh dashboard data"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#f24e1e]" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl p-3.5 z-40">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 pb-2 border-b border-slate-100 dark:border-slate-800">
                    Notifications
                  </p>
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      You&apos;re all caught up.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 mt-1">
                      {notifications.map((n) => (
                        <li key={n.id} className="py-2.5">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {n.title}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{n.detail}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Email Verification Banner */}
        {user && !user.emailVerified && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
              <MailCheck className="w-4 h-4 shrink-0" />
              <span>
                Verify your email address to secure your account.
                {verifyMsg && (
                  <strong className={`ml-2 ${verifyError ? 'text-red-600' : 'text-emerald-700'}`}>
                    {verifyMsg}
                  </strong>
                )}
              </span>
            </div>
            <button
              type="button"
              disabled={resending}
              onClick={handleResendVerification}
              className="text-xs font-semibold bg-amber-600 hover:bg-amber-700 disabled:opacity-60 disabled:cursor-not-allowed text-white px-3.5 py-1.5 rounded-lg"
            >
              {resending ? 'Sending...' : 'Resend Verification'}
            </button>
          </div>
        )}

        {/* Membership & Quota Banner */}
        {!membershipLoaded && membershipLoading ? (
          <div className="rounded-2xl bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 p-4 sm:p-5 flex items-center gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            <RefreshCw className="w-4 h-4 animate-spin text-[#f24e1e]" />
            <span>Syncing your account quota from server...</span>
          </div>
        ) : !membershipLoaded && membershipError ? (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <span>Unable to verify your account quota right now ({membershipError}).</span>
            <button
              type="button"
              onClick={() => refreshMembership().catch(() => {})}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-3.5 py-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Sync</span>
            </button>
          </div>
        ) : isPro ? (
          <div className="rounded-2xl bg-gradient-to-r from-orange-50/90 to-white dark:from-orange-950/30 dark:to-slate-900 border border-[#f24e1e]/40 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-[#FF6D00] to-[#F4511E] text-white">
                  <Crown className="w-3 h-3" /> PRO
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  Lifetime Member • Current Plan: Lifetime Pro
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Active Permanently</span>
                </span>
                {membership?.payments?.[0]?.purchased_at && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">|</span>
                    <span className="text-slate-600 dark:text-slate-300">
                      Purchased:{' '}
                      <strong>
                        {new Date(membership.payments[0].purchased_at).toLocaleDateString()}
                      </strong>
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300">
                Premium access unlocked: Video Compression, custom quality &amp; resolution controls,
                50-file batches, 100 MB/file limit, and extended history.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/membership#payments"
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#f24e1e]"
              >
                Payment History
              </Link>
              <Link
                to="/membership"
                className="text-xs font-semibold text-[#f24e1e] hover:underline"
              >
                My Membership →
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold uppercase tracking-wider bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                  FREE
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  Current Plan: Free ($0 Forever)
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-600 dark:text-slate-300">
                  Used: <strong>{membership?.usage?.todayCount ?? 0}/{membership?.limits?.dailyQuota ?? 20}</strong>
                </span>
                <span className="text-slate-400">•</span>
                <span
                  className={`font-semibold ${
                    (membership?.usage?.remainingToday ?? 20) === 0
                      ? 'text-red-600'
                      : 'text-emerald-700'
                  }`}
                >
                  Remaining: {membership?.usage?.remainingToday ?? 20}/
                  {membership?.limits?.dailyQuota ?? 20}
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-600 dark:text-slate-300">
                  Files Processed: <strong>{membership?.usage?.totalFilesProcessed ?? 0}</strong>
                </span>
              </div>

              {(membership?.usage?.remainingToday ?? 20) === 0 ? (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                  <p className="font-bold">Daily Limit Reached</p>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                    You have used all {membership?.limits?.dailyQuota ?? 20} processing operations.
                    Your daily quota will reset automatically after 24 hours.
                  </p>
                </div>
              ) : membership?.usage?.quotaRestored && (membership?.usage?.todayCount ?? 0) === 0 ? (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-bold">Daily Quota Restored</p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                    Your fresh {membership?.limits?.dailyQuota ?? 20}-operation Free quota is ready.
                  </p>
                </div>
              ) : (
                <p className="text-[11.5px] text-slate-500">
                  Up to {membership?.limits?.maxBatchFiles ?? 10} files/batch (
                  {membership?.limits?.maxFileSizeMb ?? 25} MB/file). Upgrade once for $6.99 to
                  unlock Video Compression &amp; 50-file batches.
                </p>
              )}
            </div>

            <Link
              to="/pricing"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] text-white text-xs font-semibold px-4 py-2 shadow-sm shrink-0"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Upgrade to Pro ($6.99)</span>
            </Link>
          </div>
        )}

        {/* 4 Dynamic Statistics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 animate-pulse space-y-3"
              >
                <div className="h-3.5 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-8 w-16 bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
            ))
          ) : (
            <>
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Total Processed Files</span>
                  <Files className="w-4 h-4 text-[#f24e1e]" />
                </div>
                <p className="mt-2 font-serif text-3xl font-bold text-slate-900 dark:text-white">
                  {stats.totalFiles}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Total Space Saved</span>
                  <HardDrive className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="mt-2 font-serif text-3xl font-bold text-emerald-600">
                  {formatBytes(stats.totalSaved)}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Total Compressions</span>
                  <FileArchive className="w-4 h-4 text-orange-500" />
                </div>
                <p className="mt-2 font-serif text-3xl font-bold text-slate-900 dark:text-white">
                  {stats.totalCompressions}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Total Conversions</span>
                  <ArrowLeftRight className="w-4 h-4 text-blue-600" />
                </div>
                <p className="mt-2 font-serif text-3xl font-bold text-slate-900 dark:text-white">
                  {stats.totalConversions}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            to="/compress"
            className="group bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 rounded-2xl p-5 flex items-center justify-between hover:border-[#f24e1e]/60 transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center text-[#f24e1e] shadow-xs">
                <FileArchive className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">Compress Files</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Optimize JPG, PNG, WebP, PDF &amp; ZIP archives
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#f24e1e] transition-transform group-hover:translate-x-1" />
          </Link>

          <Link
            to="/convert"
            className="group bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 rounded-2xl p-5 flex items-center justify-between hover:border-blue-500/60 transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center text-blue-600 shadow-xs">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">Convert Files</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Switch between JPG, PNG, WebP &amp; PDF formats
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-blue-600 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Firestore Error Notice with Retry */}
        {error && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-red-200 p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-red-600 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadOperations}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#f24e1e] text-white text-xs font-semibold px-3.5 py-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Folder-Based Recent Files Section */}
        <RecentFoldersSection
          folders={folders}
          loading={loading}
          onClearFolder={handleClearFolder}
        />
      </div>
    </PageShell>
  );
}
