import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Crown, CheckCircle2, Receipt, ArrowLeft, RefreshCw, ShieldCheck } from 'lucide-react';
import PageShell from '../components/PageShell';
import { useAuth } from '../context/AuthContext';

export default function MembershipPage() {
  const { user, membership, isPro, refreshMembership } = useAuth();
  const [searchParams] = useSearchParams();
  const [refreshing, setRefreshing] = useState(false);

  const paymentSuccess = searchParams.get('payment') === 'success';

  useEffect(() => {
    if (paymentSuccess) {
      refreshMembership();
    }
  }, [paymentSuccess]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshMembership();
    setRefreshing(false);
  };

  const payments = membership?.payments || [];
  const latestPayment = payments[0] || null;

  return (
    <PageShell>
      <div className="max-w-[860px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#f24e1e] mb-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Dashboard</span>
            </Link>
            <h1 className="font-serif font-bold text-3xl text-slate-900 dark:text-white">
              My Membership
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Manage your plan entitlement and one-time payment receipts.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync Status</span>
          </button>
        </div>

        {paymentSuccess && !isPro && (
          <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 text-xs sm:text-sm text-blue-800">
            Payment return detected. Waiting for backend webhook confirmation — click{' '}
            <strong>Sync Status</strong> in a few seconds if your Pro badge hasn&apos;t appeared yet.
          </div>
        )}

        {/* Current Membership Card */}
        <section
          className={`rounded-2xl border p-6 shadow-xs ${
            isPro
              ? 'bg-gradient-to-br from-orange-50/70 to-white dark:from-orange-950/20 dark:to-slate-900 border-[#f24e1e]'
              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {isPro && <Crown className="w-5 h-5 text-[#f24e1e]" />}
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Current Membership
                </span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {isPro ? 'PRO — Lifetime Membership' : 'FREE Plan'}
              </h2>
              <p className="text-xs text-slate-500">
                Account: <strong>{user?.email}</strong>
              </p>
            </div>

            {isPro ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold px-3.5 py-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Active • Never Expires</span>
              </span>
            ) : (
              <Link
                to="/pricing"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] text-white text-xs font-semibold px-4 py-2.5 shadow-sm"
              >
                <Crown className="w-4 h-4" />
                <span>Upgrade to Lifetime Pro ($6.99)</span>
              </Link>
            )}
          </div>

          {isPro && (
            <div className="mt-5 pt-5 border-t border-orange-200/60 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-slate-400">Membership Type</p>
                <p className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                  Lifetime (One-Time)
                </p>
              </div>
              <div>
                <p className="text-slate-400">Payment Amount</p>
                <p className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                  ${latestPayment ? latestPayment.amount.toFixed(2) : '6.99'} USD – Paid Once
                </p>
              </div>
              <div>
                <p className="text-slate-400">Purchase Date</p>
                <p className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                  {latestPayment?.purchased_at
                    ? new Date(latestPayment.purchased_at).toLocaleDateString()
                    : 'Verified'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Transaction ID</p>
                <p className="font-mono font-semibold text-slate-700 dark:text-slate-300 mt-0.5 truncate">
                  {latestPayment?.transaction_id || 'Verified'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Payment History */}
        <section
          id="payments"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#f24e1e]" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Payment History</h2>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>No recurring billing</span>
            </span>
          </div>

          {payments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No payments recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-6 font-semibold">Date</th>
                    <th className="py-3 px-6 font-semibold">Transaction ID</th>
                    <th className="py-3 px-6 font-semibold">Provider</th>
                    <th className="py-3 px-6 font-semibold">Amount</th>
                    <th className="py-3 px-6 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {payments.map((p) => (
                    <tr key={p.transaction_id}>
                      <td className="py-3 px-6 text-slate-600 dark:text-slate-300">
                        {new Date(p.purchased_at).toLocaleString()}
                      </td>
                      <td className="py-3 px-6 font-mono text-slate-700 dark:text-slate-200">
                        {p.transaction_id}
                      </td>
                      <td className="py-3 px-6 text-slate-500">{p.payment_provider}</td>
                      <td className="py-3 px-6 font-bold text-slate-800 dark:text-slate-100">
                        ${Number(p.amount).toFixed(2)} {p.currency}
                      </td>
                      <td className="py-3 px-6">
                        <span className="inline-block rounded-full bg-emerald-100 text-emerald-700 font-semibold px-2.5 py-0.5 text-[10.5px] uppercase">
                          {p.payment_status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </PageShell>
  );
}
