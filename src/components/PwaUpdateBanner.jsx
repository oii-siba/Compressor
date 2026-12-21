import React from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { usePwa } from '../context/PwaContext';

export default function PwaUpdateBanner() {
  const pwa = usePwa();
  if (!pwa) return null;

  const { updateAvailable, applyUpdate, dismissUpdate, isOnline } = pwa;

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-full border border-amber-200 dark:border-amber-800 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 shadow-lg backdrop-blur-sm"
        >
          <WifiOff className="w-3.5 h-3.5 text-[#F4511E] shrink-0" />
          <span>Offline — cloud features require internet</span>
        </div>
      )}

      {updateAvailable && (
        <div
          role="status"
          aria-live="polite"
          className="saas-section-reveal fixed bottom-4 right-4 z-50 max-w-sm rounded-2xl border border-orange-200/90 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-4 shadow-[0_14px_36px_rgba(244,81,30,0.14),0_6px_18px_rgba(15,23,42,0.08)] flex items-start gap-3"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FF6D00] to-[#F4511E] text-white flex items-center justify-center shrink-0">
            <RefreshCw className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              New version available
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Refresh to load the latest Compressor improvements.
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={applyUpdate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] text-white text-[11.5px] font-semibold px-3 py-1.5 shadow-xs hover:brightness-105 cursor-pointer"
              >
                Update Now
              </button>
              <button
                type="button"
                onClick={dismissUpdate}
                className="text-[11.5px] font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 px-2 py-1 cursor-pointer"
              >
                Later
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissUpdate}
            aria-label="Dismiss update notification"
            className="text-slate-400 hover:text-slate-600 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
