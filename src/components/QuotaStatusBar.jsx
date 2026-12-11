import React from 'react';
import { Link } from 'react-router-dom';
import { Crown, Gauge, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function QuotaStatusBar({
  uploadedCount = null,
  succeededCount = null,
  failedCount = null,
  compact = false,
}) {
  const {
    user,
    membership,
    membershipLoading,
    membershipLoaded,
    membershipError,
    isPro,
    refreshMembership,
  } = useAuth();
  const dailyQuota = membership?.limits?.dailyQuota ?? 20;
  const used = membership?.usage?.todayCount ?? 0;
  const remaining = membership?.usage?.remainingToday ?? dailyQuota;
  const limitReached = remaining === 0;
  const quotaRestored = Boolean(membership?.usage?.quotaRestored && used === 0);

  if (user && !membershipLoaded && membershipLoading) {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900/80 px-3 py-1.5 text-[11.5px] text-slate-500 ${
          compact ? '' : 'mb-2.5'
        }`}
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f24e1e]" />
        <span>Syncing account quota...</span>
      </div>
    );
  }

  if (user && !membershipLoaded && membershipError) {
    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-1.5 text-[11.5px] text-amber-800 dark:text-amber-200 ${
          compact ? '' : 'mb-2.5'
        }`}
      >
        <span>Unable to verify account quota.</span>
        <button
          type="button"
          onClick={() => refreshMembership().catch(() => {})}
          className="inline-flex items-center gap-1 font-semibold text-[#f24e1e] hover:underline"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (isPro) {
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200/70 dark:border-orange-900/40 bg-orange-50/70 dark:bg-orange-950/20 px-3 py-1.5 text-[11.5px] ${
          compact ? '' : 'mb-2.5'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
          <span className="inline-flex items-center gap-1 font-bold text-[#f24e1e]">
            <Crown className="w-3.5 h-3.5" />
            <span>Lifetime Pro</span>
          </span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span>
            No Free 20-unit cap ({membership?.limits?.maxBatchFiles || 50} files/batch,{' '}
            {membership?.limits?.maxFileSizeMb || 100} MB/file)
          </span>
        </div>
        {uploadedCount !== null && (
          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <span>
              Uploaded: <strong>{uploadedCount}</strong>
            </span>
            {succeededCount !== null && (
              <>
                <span>•</span>
                <span className="text-emerald-700">
                  Succeeded: <strong>{succeededCount}</strong>
                </span>
              </>
            )}
            {failedCount !== null && failedCount > 0 && (
              <>
                <span>•</span>
                <span className="text-red-600">
                  Failed: <strong>{failedCount}</strong>
                </span>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900/80 px-3 py-1.5 text-[11.5px] ${
        compact ? '' : 'mb-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
        <Gauge className="w-3.5 h-3.5 text-[#f24e1e] shrink-0" />
        <span>
          Remaining:{' '}
          <strong className={limitReached ? 'text-red-600' : 'text-emerald-700'}>
            {remaining}/{dailyQuota}
          </strong>
        </span>
        <span className="text-slate-300 dark:text-slate-700">•</span>
        <span className="text-slate-500 dark:text-slate-400">
          Used: <strong>{used}/{dailyQuota}</strong>
        </span>
        {limitReached && (
          <>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="font-semibold text-red-600">Daily Limit Reached</span>
          </>
        )}
        {quotaRestored && (
          <>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="font-semibold text-emerald-700">Daily Quota Restored</span>
          </>
        )}
        {uploadedCount !== null && (
          <>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>
              Uploaded: <strong>{uploadedCount}</strong>
            </span>
          </>
        )}
        {succeededCount !== null && (
          <>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="text-emerald-700">
              Succeeded: <strong>{succeededCount}</strong>
            </span>
          </>
        )}
        {failedCount !== null && failedCount > 0 && (
          <>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="text-red-600">
              Failed: <strong>{failedCount}</strong>
            </span>
          </>
        )}
      </div>

      {user ? (
        <Link to="/pricing" className="text-[11px] font-semibold text-[#f24e1e] hover:underline">
          Upgrade ($6.99 once)
        </Link>
      ) : (
        <span className="text-[11px] text-slate-400">Free Plan (20 ops / cycle)</span>
      )}
    </div>
  );
}
