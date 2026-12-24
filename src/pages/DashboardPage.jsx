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
  CheckCircle2,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import RecentFoldersSection from '../components/RecentFoldersSection';
import CloudSavedFilesSection from '../components/CloudSavedFilesSection';
import { useAuth } from '../context/AuthContext';
import {
  deleteUserOperation,
  fetchUserOperations,
  subscribeUserOperations,
} from '../services/firestoreHistory';
import { getCachedOperations } from '../services/userCache';
import { groupOperationsByFolder } from '../utils/folderCategories';
import { formatBytes } from '../utils/compressFile';

export default function DashboardPage() {
  const {
    user,
    userProfile,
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
  const activeUidRef = useRef(user?.uid || null);

  useEffect(() => {
    const nextUid = user?.uid || null;
    activeUidRef.current = nextUid;
    const cached = getCachedOperations(nextUid);
    setOperations(cached || []);
    setLoading(Boolean(nextUid) && !cached);
    setSyncing(false);
    setError('');
  }, [user?.uid]);

  const loadOperations = useCallback(async () => {
    const targetUid = user?.uid;
    if (!targetUid) return;
    const hasCache = Boolean(getCachedOperations(targetUid));
    if (!hasCache) setLoading(true);
    setSyncing(true);
    setError('');
    try {
      const rows = await fetchUserOperations(targetUid);
      if (activeUidRef.current !== targetUid) return;
      setOperations(rows);
    } catch (err) {
      if (activeUidRef.current !== targetUid) return;
      if (!hasCache) {
        setError(err.message || 'Unable to load your processing history from Firestore.');
      }
    } finally {
      if (activeUidRef.current === targetUid) {
        setLoading(false);
        setSyncing(false);
      }
    }
  }, [user?.uid]);

  useEffect(() => {
    const targetUid = user?.uid;
    if (!targetUid) return undefined;
    const unsubscribe = subscribeUserOperations(targetUid, {
      onData: (rows) => {
        if (activeUidRef.current !== targetUid) return;
        setOperations(rows);
        setLoading(false);
        setSyncing(false);
        setError('');
      },
      onError: (err) => {
        if (activeUidRef.current !== targetUid) return;
        setLoading(false);
        setSyncing(false);
        if (!getCachedOperations(targetUid)) {
          setError(err?.message || 'Unable to load your processing history from Firestore.');
        }
      },
    });
    return () => unsubscribe();
  }, [user?.uid]);

  useEffect(() => {
    console.info('[AuthDiag] DashboardPage auth state:', {
      hasUser: Boolean(user),
      uid: user?.uid || null,
      emailVerified: Boolean(user?.emailVerified),
    });
  }, [user?.uid, user?.emailVerified]);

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
    const totalCompressions = operations.filter(
      (op) => op.operationType === 'compress' || op.operationType === 'compression'
    ).length;
    const totalConversions = operations.filter(
      (op) => op.operationType === 'convert' || op.operationType === 'conversion'
    ).length;
    return { totalFiles, totalSaved, totalCompressions, totalConversions };
  }, [operations]);

  const folders = useMemo(() => groupOperationsByFolder(operations), [operations]);

  const handleClearFolder = async (folder) => {
    if (!user?.uid || !folder?.files?.length) return;
    try {
      await Promise.all(
        folder.files.map((item) => deleteUserOperation(user.uid, item.id, item.storagePath))
      );
      const removedIds = new Set(folder.files.map((f) => f.id));
      setOperations((prev) => prev.filter((op) => !removedIds.has(op.id)));
    } catch (err) {
      setError(err.message || 'Failed to clear folder history.');
    }
  };

  const handleDeleteCloudOperation = async (item) => {
    if (!user?.uid || !item?.id) return;
    await deleteUserOperation(user.uid, item.id, item.storagePath);
    setOperations((prev) => prev.filter((op) => op.id !== item.id));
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
                <div className="absolute right-0 mt-2 w-[calc(100vw-3rem)] max-w-[320px] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl p-3.5 z-40">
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

        {/* Unlimited Free Plan Banner */}
        <div className="rounded-2xl bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-700">
                FREE &amp; UNLIMITED
              </span>
              <span className="font-bold text-slate-900 dark:text-white">
                All Compressor &amp; Converter Tools Unlocked ($0 Forever)
              </span>
            </div>
            <p className="text-[11.5px] text-slate-600 dark:text-slate-300">
              No daily file limits or subscriptions. Compress and convert images, PDFs, videos, and
              ZIP archives locally in your browser.
            </p>
          </div>

          <Link
            to="/compress"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] text-white text-xs font-semibold px-4 py-2 shadow-sm shrink-0"
          >
            <span>Start Compressing</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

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
              <div className="saas-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-[0_4px_18px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Total Processed Files</span>
                  <Files className="w-4 h-4 text-[#f24e1e]" />
                </div>
                <p className="mt-2 font-serif text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {stats.totalFiles}
                </p>
              </div>

              <div className="saas-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-[0_4px_18px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Total Space Saved</span>
                  <HardDrive className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <p className="mt-2 font-serif text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatBytes(stats.totalSaved)}
                </p>
              </div>

              <div className="saas-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-[0_4px_18px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Total Compressions</span>
                  <FileArchive className="w-4 h-4 text-orange-500" />
                </div>
                <p className="mt-2 font-serif text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {stats.totalCompressions}
                </p>
              </div>

              <div className="saas-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-[0_4px_18px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Total Conversions</span>
                  <ArrowLeftRight className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                </div>
                <p className="mt-2 font-serif text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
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

        {/* Cross-Device Saved Cloud Files Section */}
        <CloudSavedFilesSection
          operations={operations}
          loading={loading}
          onDeleteOperation={handleDeleteCloudOperation}
        />
      </div>
    </PageShell>
  );
}
