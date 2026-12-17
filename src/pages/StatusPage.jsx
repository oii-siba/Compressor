import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, XCircle, ServerOff } from 'lucide-react';
import PageShell from '../components/PageShell';
import { apiRequest } from '../services/api';

function StatusBadge({ status, label }) {
  if (status === 'Operational' || status === 'healthy') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>{label || 'Operational'}</span>
      </span>
    );
  }
  if (status === 'Degraded Performance') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-100 px-3 py-1 rounded-full">
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>Degraded Performance</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-100 px-3 py-1 rounded-full">
      <XCircle className="w-3.5 h-3.5" />
      <span>Service Unavailable</span>
    </span>
  );
}

export default function StatusPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/health');
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err.message || 'Backend health-check endpoint is unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  return (
    <PageShell>
      <div className="max-w-[780px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="text-center mb-7">
          <h1 className="font-serif font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
            System Status
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Live service health reported directly from the compressor backend health-check API.
          </p>
        </div>

        <div className="bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              {loading ? (
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Checking backend health...
                </p>
              ) : error ? (
                <div className="flex items-center gap-2 text-red-600 font-semibold text-sm">
                  <ServerOff className="w-4 h-4" />
                  <span>Status Data Unavailable</span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5">
                  <StatusBadge
                    status={health.overall || health.status}
                    label={
                      health.overall === 'Operational' || health.status === 'healthy'
                        ? 'All Systems Operational'
                        : health.overall
                    }
                  />
                  <span className="text-xs text-slate-500">
                    Checked {new Date(health.checkedAt || health.timestamp).toLocaleTimeString()}
                    {typeof health.uptime === 'number' ? ` • Uptime ${health.uptime}s` : ''}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={fetchStatus}
              disabled={loading}
              className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {error ? (
            <div className="bg-white dark:bg-slate-950 rounded-xl border border-red-200 dark:border-red-900 p-6 text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Backend health-check endpoint is currently unreachable
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Start the Express backend (<code>npm run server</code>) to view live health-check
                metrics. ({error})
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-950 rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {(health?.services || []).map((svc) => (
                <div
                  key={svc.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {svc.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {svc.detail}
                    </p>
                  </div>
                  <StatusBadge status={svc.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageShell>
  );
}
