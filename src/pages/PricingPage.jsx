import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, X as XIcon, Crown, Infinity as InfinityIcon, Loader2, AlertCircle } from 'lucide-react';
import PageShell from '../components/PageShell';
import { useAuth } from '../context/AuthContext';
import { auth } from '../config/firebase';

const FREE_FEATURES = [
  'Basic Image Compression',
  'Basic PDF Compression',
  'ZIP Creation',
  'Basic Image Conversion',
  'Images to PDF conversion',
  'Limited processing quota (20/day)',
  'Maximum 10 files per batch',
  'Maximum 25 MB per file',
  'Basic compression settings',
  'Limited file history',
  'Standard processing priority',
];

const PRO_FEATURES = [
  'Everything included in Free',
  'Lifetime Premium Access',
  'Advanced Image Compression',
  'Advanced PDF Compression',
  'Video Compression (FFmpeg.wasm)',
  'Advanced File Conversion',
  'Higher file-size limits (up to 100 MB)',
  'Batch processing up to 50 files',
  'Custom compression quality',
  'Advanced resolution controls',
  'Extended file history',
  'Priority processing where supported',
  'Priority customer support',
  'Access to future Pro features',
];

const COMPARISON_ROWS = [
  { feature: 'Price', free: '$0 Forever', pro: '$6.99 One-Time' },
  { feature: 'Billing Type', free: 'Free Forever', pro: 'No Subscriptions / No Renewal' },
  { feature: 'Batch Limit', free: 'Up to 10 files', pro: 'Up to 50 files' },
  { feature: 'Max File Size', free: '25 MB per file', pro: 'Up to 100 MB per file' },
  { feature: 'Daily Quota', free: '20 files / day', pro: 'Up to 500 files / day' },
  { feature: 'Image, PDF & ZIP Compression', free: true, pro: true },
  { feature: 'Video Compression (FFmpeg.wasm)', free: false, pro: true },
  { feature: 'Custom Quality & Resolution Controls', free: false, pro: true },
  { feature: 'Future Pro Features', free: false, pro: true },
];

export default function PricingPage() {
  const { user, isPro } = useAuth();
  const navigate = useNavigate();
  const [loadingCheckout, setLoadingCheckout] = useState(false);
  const [checkoutNotice, setCheckoutNotice] = useState('');

  const handleCheckout = async () => {
    setCheckoutNotice('');

    if (!user || !auth?.currentUser) {
      navigate('/login', { state: { from: '/pricing' } });
      return;
    }

    if (isPro) {
      navigate('/membership');
      return;
    }

    setLoadingCheckout(true);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch('/api/payments/create-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setCheckoutNotice(data.error || 'Unable to start checkout.');
        return;
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
    } catch (err) {
      setCheckoutNotice(err.message || 'Network error while connecting to payment service.');
    } finally {
      setLoadingCheckout(false);
    }
  };

  return (
    <PageShell>
      <div className="max-w-[980px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-orange-950/40 text-[#f24e1e] text-[11px] font-bold uppercase tracking-[0.14em] px-3.5 py-1">
            <InfinityIcon className="w-3.5 h-3.5" />
            <span>No Subscriptions • Pay Once</span>
          </span>
          <h1 className="mt-3 font-serif font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
            Simple Lifetime Pricing
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Start free forever, or unlock Lifetime Pro with a single $6.99 USD payment. No monthly
            fees, no renewals.
          </p>
        </div>

        {checkoutNotice && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200 max-w-2xl mx-auto">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{checkoutNotice}</span>
          </div>
        )}

        {/* Two Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* FREE PLAN */}
          <div className="bg-white dark:bg-slate-900 rounded-[22px] border border-slate-200/90 dark:border-slate-800 shadow-xs p-6 sm:p-7 flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">FREE</h2>
                <span className="text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-1 rounded-full">
                  Forever
                </span>
              </div>

              <div className="mt-5 flex items-baseline gap-2">
                <span className="font-serif text-4xl sm:text-5xl font-bold text-slate-900 dark:text-white">
                  $0
                </span>
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  / Forever
                </span>
              </div>

              <ul className="mt-6 space-y-2.5">
                {FREE_FEATURES.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-center gap-2.5 text-[13px] text-slate-600 dark:text-slate-300"
                  >
                    <Check className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8">
              <Link
                to={user ? '/compress' : '/signup'}
                className="block w-full text-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-white text-sm font-semibold py-3 transition-colors"
              >
                Get Started Free
              </Link>
            </div>
          </div>

          {/* LIFETIME PRO PLAN */}
          <div className="relative bg-white dark:bg-slate-900 rounded-[22px] border-2 border-[#f24e1e] shadow-[0_18px_44px_-12px_rgba(242,78,30,0.24)] p-6 sm:p-7 flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crown className="w-5 h-5 text-[#f24e1e]" />
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    PRO LIFETIME
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider bg-orange-100 text-[#f24e1e] px-2.5 py-0.5 rounded-full">
                    Most Popular
                  </span>
                  <span className="text-[10.5px] font-bold uppercase tracking-wider bg-slate-900 text-white px-2.5 py-0.5 rounded-full">
                    Lifetime Access
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-baseline gap-2">
                  <span className="font-serif text-4xl sm:text-5xl font-bold text-slate-900 dark:text-white">
                    $6.99
                  </span>
                  <span className="text-xs font-bold text-[#f24e1e] uppercase tracking-wider">
                    USD
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] font-extrabold tracking-[0.12em] uppercase text-emerald-600">
                  ONE-TIME PAYMENT • LIFETIME ACCESS
                </p>
              </div>

              <ul className="mt-6 space-y-2.5">
                {PRO_FEATURES.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-center gap-2.5 text-[13px] text-slate-700 dark:text-slate-200"
                  >
                    <Check className="w-4 h-4 text-[#f24e1e] shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8">
              {isPro ? (
                <Link
                  to="/membership"
                  className="block w-full text-center rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold py-3 shadow-sm transition-colors"
                >
                  Lifetime Pro Active — View Membership
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={loadingCheckout}
                  onClick={handleCheckout}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] hover:from-[#ff6a3c] hover:to-[#e03e12] text-white text-sm font-semibold py-3 shadow-[0_6px_18px_rgba(234,67,21,0.3)] transition-all disabled:opacity-60"
                >
                  {loadingCheckout ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Preparing Checkout...</span>
                    </>
                  ) : (
                    <>
                      <Crown className="w-4 h-4" />
                      <span>Get Lifetime Pro Access</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Feature Comparison Table */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
              Plan Comparison
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-6 font-semibold">Feature</th>
                  <th className="py-3 px-6 font-semibold">Free ($0)</th>
                  <th className="py-3 px-6 font-semibold text-[#f24e1e]">
                    Lifetime Pro ($6.99 Once)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-3 px-6 font-medium text-slate-800 dark:text-slate-200">
                      {row.feature}
                    </td>
                    <td className="py-3 px-6 text-slate-500">
                      {typeof row.free === 'boolean' ? (
                        row.free ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <XIcon className="w-4 h-4 text-slate-300" />
                        )
                      ) : (
                        row.free
                      )}
                    </td>
                    <td className="py-3 px-6 font-semibold text-slate-800 dark:text-slate-100">
                      {typeof row.pro === 'boolean' ? (
                        row.pro ? (
                          <Check className="w-4 h-4 text-[#f24e1e]" />
                        ) : (
                          <XIcon className="w-4 h-4 text-slate-300" />
                        )
                      ) : (
                        row.pro
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
