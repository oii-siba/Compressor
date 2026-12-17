import React from 'react';
import { Infinity as InfinityIcon } from 'lucide-react';

export default function QuotaStatusBar({
  uploadedCount = null,
  succeededCount = null,
  failedCount = null,
  compact = false,
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/70 dark:border-emerald-900/40 bg-emerald-50/60 dark:bg-emerald-950/20 px-3 py-1.5 text-[11.5px] ${
        compact ? '' : 'mb-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
        <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
          <InfinityIcon className="w-3.5 h-3.5" />
          <span>Unlimited Free Access</span>
        </span>
        <span className="text-slate-300 dark:text-slate-700">•</span>
        <span>No daily limit • 100% local in-browser processing</span>
      </div>

      {uploadedCount !== null && (
        <div className="flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
          <span>
            Uploaded: <strong>{uploadedCount}</strong>
          </span>
          {succeededCount !== null && (
            <>
              <span>•</span>
              <span className="text-emerald-700 dark:text-emerald-400">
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
