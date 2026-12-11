import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, Check, X, Lock, Sparkles } from 'lucide-react';
import QuotaStatusBar from './QuotaStatusBar';

const PRO_BENEFITS = [
  'Video compression (MP4, MOV, WebM)',
  'Custom compression quality & resolution controls',
  'Advanced conversion (AVIF, PDF pages to JPG/PNG)',
  'Batch processing up to 50 files & 100 MB per file',
  'Up to 500 files/day & extended processing history',
];

export default function PremiumLockModal({
  isOpen,
  onClose,
  featureName = 'Pro Feature',
  description = '',
}) {
  const navigate = useNavigate();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="premium-lock-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-orange-200 dark:border-orange-900/50 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-[#FF6D00] to-[#F4511E] px-6 py-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold uppercase tracking-wider mb-2.5">
            <Lock className="w-3 h-3" />
            <span>{featureName}</span>
          </div>

          <h2 id="premium-lock-title" className="font-serif font-bold text-xl sm:text-2xl leading-snug">
            Unlock the Full Power of Compressor
          </h2>
          <p className="text-xs sm:text-sm text-orange-50 mt-1.5 leading-relaxed">
            Upgrade to Lifetime Pro for just <strong>$6.99</strong>. Pay once and enjoy premium features forever.
          </p>
        </div>

        <div className="p-6 space-y-5">
          {description && (
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/70 dark:border-orange-800/50 rounded-xl px-3.5 py-2.5">
              {description}
            </p>
          )}

          <QuotaStatusBar compact />

          <div className="flex items-baseline justify-between rounded-2xl bg-slate-50 dark:bg-slate-800/60 px-4 py-3 border border-slate-200/80 dark:border-slate-700">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#F4511E]">
                Lifetime Pro Access
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                One-time payment • No recurring billing
              </p>
            </div>
            <div className="text-right">
              <span className="font-serif font-bold text-2xl text-slate-900 dark:text-white">$6.99</span>
              <span className="block text-[10px] font-semibold text-slate-500">USD once</span>
            </div>
          </div>

          <ul className="space-y-2">
            {PRO_BENEFITS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200">
                <Check className="w-4 h-4 text-[#F4511E] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/pricing');
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:from-[#ff7b1a] hover:to-[#e03e12] text-white text-sm font-semibold px-4 py-2.5 shadow-md transition-all"
            >
              <Crown className="w-4 h-4" />
              <span>Upgrade to Pro</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium px-4 py-2.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-slate-400" />
              <span>Maybe Later</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
