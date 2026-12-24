import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Trash2,
  History,
  Search,
  Eye,
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import { useAuth } from '../context/AuthContext';
import {
  fetchUserOperations,
  deleteUserOperation,
  clearAllUserOperations,
} from '../services/firestoreHistory';
import { downloadCloudFile } from '../services/cloudStorage';
import { getCachedOperations } from '../services/userCache';
import { formatBytes } from '../utils/compressFile';

const PAGE_SIZE = 10;

function getNormalizedOpCategory(item) {
  const raw = String(item?.operationType || item?.operation || item?.type || '')
    .trim()
    .toLowerCase();
  if (raw === 'convert' || raw === 'conversion' || raw.includes('convert')) {
    return 'convert';
  }
  if (
    raw === 'compress' ||
    raw === 'compression' ||
    raw === 'zip' ||
    raw.includes('compress') ||
    raw.includes('archive')
  ) {
    return 'compress';
  }
  const inFmt = String(item?.inputFormat || '').trim().toUpperCase();
  const outFmt = String(item?.outputFormat || '').trim().toUpperCase();
  if (inFmt && outFmt && inFmt !== outFmt && outFmt !== 'ZIP') {
    return 'convert';
  }
  return 'compress';
}

export default function HistoryPage() {
  const { user, loading: authLoading } = useAuth();
  const initialCached = useMemo(() => getCachedOperations(user?.uid), [user?.uid]);
  const [items, setItems] = useState(() => initialCached || []);
  const [loading, setLoading] = useState(() => !initialCached);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Search, Filters, Sort, Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [opFilter, setOpFilter] = useState('all'); // 'all' | 'compress' | 'convert'
  const [formatFilter, setFormatFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('newest'); // 'newest' | 'oldest'
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Modals
  const [detailItem, setDetailItem] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const activeUidRef = useRef(user?.uid || null);

  useEffect(() => {
    const nextUid = user?.uid || null;
    activeUidRef.current = nextUid;
    const cached = getCachedOperations(nextUid);
    setItems(cached || []);
    setLoading(Boolean(nextUid) && !cached);
    setError('');
    setSuccessMsg('');
    setDetailItem(null);
    setConfirmClear(false);
  }, [user?.uid]);

  const loadHistory = useCallback(async () => {
    const targetUid = user?.uid;
    if (!targetUid) {
      setLoading(false);
      return;
    }
    const hasCache = Boolean(getCachedOperations(targetUid));
    if (!hasCache) setLoading(true);
    setError('');
    try {
      const rows = await fetchUserOperations(targetUid);
      if (activeUidRef.current !== targetUid) return;
      setItems(rows);
    } catch (err) {
      if (activeUidRef.current !== targetUid) return;
      if (!hasCache) {
        setError(err.message || 'Failed to load processing history.');
      }
    } finally {
      if (activeUidRef.current === targetUid) {
        setLoading(false);
      }
    }
  }, [user?.uid]);

  useEffect(() => {
    if (!authLoading) loadHistory();
  }, [authLoading, loadHistory]);

  const availableFormats = useMemo(() => {
    const set = new Set(items.map((i) => i.outputFormat).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const matchesSearch = !q || (item.fileName || '').toLowerCase().includes(q);
      const matchesOp = opFilter === 'all' || getNormalizedOpCategory(item) === opFilter;
      const matchesFormat =
        formatFilter === 'all' ||
        String(item.outputFormat || '').toUpperCase() === String(formatFilter).toUpperCase();
      return matchesSearch && matchesOp && matchesFormat;
    });

    return [...filtered].sort((a, b) =>
      sortOrder === 'newest'
        ? (b.createdAtMs || 0) - (a.createdAtMs || 0)
        : (a.createdAtMs || 0) - (b.createdAtMs || 0)
    );
  }, [items, searchQuery, opFilter, formatFilter, sortOrder]);

  const visibleItems = filteredItems.slice(0, visibleCount);
  const hasMore = visibleCount < filteredItems.length;

  const notifySuccess = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const handleDeleteOne = async (item) => {
    try {
      await deleteUserOperation(user.uid, item.id, item.storagePath);
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      if (detailItem?.id === item.id) setDetailItem(null);
      notifySuccess('File and operation record deleted permanently.');
    } catch (err) {
      setError(err.message || 'Failed to delete record.');
    }
  };

  const handleClearAll = async () => {
    try {
      const deleted = await clearAllUserOperations(user.uid);
      setItems([]);
      setConfirmClear(false);
      notifySuccess(`Cleared ${deleted} history record(s).`);
    } catch (err) {
      setError(err.message || 'Failed to clear history.');
      setConfirmClear(false);
    }
  };

  return (
    <PageShell>
      <div className="max-w-[1020px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-5">
        {/* Header */}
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
              Processing History
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Complete log of your private compressions and conversions stored in Cloud Firestore.
            </p>
          </div>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold px-3.5 py-2 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear History</span>
            </button>
          )}
        </div>

        {/* Success Notification */}
        {successMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Search, Filter & Sort Controls */}
        <div className="bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search by filename..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#f24e1e]"
            />
          </div>

          <select
            value={opFilter}
            onChange={(e) => {
              setOpFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Operations</option>
            <option value="compress">Compressions Only</option>
            <option value="convert">Conversions Only</option>
          </select>

          <select
            value={formatFilter}
            onChange={(e) => {
              setFormatFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            {availableFormats.map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt === 'all' ? 'All Output Formats' : fmt}
              </option>
            ))}
          </select>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
          </select>
        </div>

        {/* Content */}
        {error ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-red-200 p-8 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{error}</p>
            <button
              type="button"
              onClick={loadHistory}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#f24e1e] text-white text-xs font-semibold px-4 py-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : loading ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-14 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse"
              />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-10 text-center">
            <History className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {items.length === 0
                ? 'No processing history yet'
                : 'No records match your current filters'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {items.length === 0
                ? 'Compress or convert a file to record your first operation.'
                : 'Try clearing your search or format filter.'}
            </p>
            {items.length === 0 && (
              <Link
                to="/compress"
                className="mt-4 inline-block rounded-xl bg-[#f24e1e] text-white text-xs font-semibold px-4 py-2"
              >
                Compress a file
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 shadow-xs">
              {visibleItems.map((item) => {
                const pct =
                  item.originalSize > 0
                    ? Math.max(0, Math.round(((item.savedBytes || 0) / item.originalSize) * 100))
                    : 0;

                return (
                  <div
                    key={item.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            getNormalizedOpCategory(item) === 'compress'
                              ? 'bg-orange-100 text-[#f24e1e]'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {item.operationType || item.operation || getNormalizedOpCategory(item)}
                        </span>
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {item.fileName}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                        <span>
                          {item.inputFormat} → {item.outputFormat}
                        </span>
                        <span>•</span>
                        <span>{formatBytes(item.originalSize || 0)}</span>
                        <span>→</span>
                        <span className="font-semibold text-emerald-600">
                          {formatBytes(item.outputSize || 0)}
                        </span>
                        {pct > 0 && (
                          <span className="text-emerald-700 font-semibold">(-{pct}%)</span>
                        )}
                        <span>•</span>
                        <span className="text-slate-400">
                          {new Date(item.createdAtMs).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold px-2.5 py-1.5 rounded-lg"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>

                      {(item.storagePath || item.downloadUrl) && (
                        <button
                          type="button"
                          onClick={() => downloadCloudFile(item).catch((e) => setError(e.message))}
                          className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold px-2.5 py-1.5 rounded-lg cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#f24e1e]" />
                          <span>Download</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteOne(item)}
                        aria-label={`Delete ${item.fileName}`}
                        className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {hasMore && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-xs font-semibold text-slate-700 dark:text-slate-200 px-5 py-2.5 shadow-xs"
                >
                  Load More ({filteredItems.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Operation Details Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-md p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Operation Details
              </h3>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-400">File Name</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-100 break-all mt-0.5">
                  {detailItem.fileName}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Operation</dt>
                <dd className="font-semibold uppercase text-[#f24e1e] mt-0.5">
                  {detailItem.operationType}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Formats</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                  {detailItem.inputFormat} → {detailItem.outputFormat}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Status</dt>
                <dd className="font-semibold text-emerald-600 mt-0.5">{detailItem.status}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Original Size</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                  {formatBytes(detailItem.originalSize || 0)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Processed Size</dt>
                <dd className="font-semibold text-emerald-600 mt-0.5">
                  {formatBytes(detailItem.outputSize || 0)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Space Saved</dt>
                <dd className="font-semibold text-emerald-600 mt-0.5">
                  {formatBytes(detailItem.savedBytes || 0)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Timestamp</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                  {new Date(detailItem.createdAtMs).toLocaleString()}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Clear Confirmation Modal */}
      {confirmClear && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setConfirmClear(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-sm p-6 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Clear all history?
            </h3>
            <p className="text-xs text-slate-500">
              This will permanently delete all {items.length} operation records from your Firestore
              history.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="flex-1 rounded-xl bg-red-600 hover:bg-red-700 py-2 text-xs font-semibold text-white"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
