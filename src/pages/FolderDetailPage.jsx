import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Trash2,
  X,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  FolderOpen,
  Search,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import { useAuth } from '../context/AuthContext';
import { deleteUserOperation, fetchUserOperations } from '../services/firestoreHistory';
import { downloadCloudFile } from '../services/cloudStorage';
import { getCachedOperations } from '../services/userCache';
import { groupOperationsByFolder, SMART_FOLDERS } from '../utils/folderCategories';
import { formatBytes } from '../utils/compressFile';

export default function FolderDetailPage() {
  const { folderId } = useParams();
  const { user } = useAuth();

  const [operations, setOperations] = useState(() => getCachedOperations(user?.uid) || []);
  const [loading, setLoading] = useState(() => !getCachedOperations(user?.uid));
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [detailItem, setDetailItem] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'largest'

  const loadFolder = useCallback(async () => {
    if (!user?.uid) return;
    const hasCache = Boolean(getCachedOperations(user.uid));
    if (!hasCache) setLoading(true);
    setError('');
    try {
      const rows = await fetchUserOperations(user.uid);
      setOperations(rows);
    } catch (err) {
      if (!hasCache) {
        setError(err.message || 'Failed to load folder files.');
      }
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadFolder();
  }, [loadFolder]);

  const folderData = useMemo(() => {
    const grouped = groupOperationsByFolder(operations);
    return (
      grouped.find((f) => f.id === folderId) || {
        ...SMART_FOLDERS[SMART_FOLDERS.length - 1],
        files: [],
        count: 0,
        totalSize: 0,
        lastActivity: null,
      }
    );
  }, [operations, folderId]);

  const displayedFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = folderData.files.filter(
      (f) => !q || (f.fileName || '').toLowerCase().includes(q)
    );
    return [...filtered].sort((a, b) => {
      if (sortBy === 'oldest') return (a.createdAtMs || 0) - (b.createdAtMs || 0);
      if (sortBy === 'largest') return (b.outputSize || 0) - (a.outputSize || 0);
      return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    });
  }, [folderData.files, searchQuery, sortBy]);

  const handleDelete = async (e, item) => {
    e.stopPropagation();
    try {
      await deleteUserOperation(user.uid, item.id, item.storagePath);
      setOperations((prev) => prev.filter((op) => op.id !== item.id));
      if (detailItem?.id === item.id) setDetailItem(null);
      setSuccessMsg('File and record deleted permanently.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setError(err.message || 'Failed to delete file record.');
    }
  };

  const Icon = folderData.icon;

  return (
    <PageShell>
      <div className="max-w-[1020px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-5">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#f24e1e]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </Link>

        {/* Folder Header */}
        <div className="bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center text-[#f24e1e] shadow-xs">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-serif font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
                {folderData.name}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {folderData.count} {folderData.count === 1 ? 'file' : 'files'} •{' '}
                {formatBytes(folderData.totalSize)} total processed size
              </p>
            </div>
          </div>

          <Link
            to={folderData.toolRoute}
            className="rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] text-white text-xs font-semibold px-4 py-2.5 shadow-sm"
          >
            Process New File
          </Link>
        </div>

        {/* Search & Sort Bar */}
        {folderData.files.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search in ${folderData.name}...`}
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#f24e1e]"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="largest">Sort: Largest Size</option>
            </select>
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{successMsg}</span>
          </div>
        )}

        {error ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-red-200 p-8 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{error}</p>
            <button
              type="button"
              onClick={loadFolder}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#f24e1e] text-white text-xs font-semibold px-4 py-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : loading ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-14 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse"
              />
            ))}
          </div>
        ) : displayedFiles.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-10 text-center">
            <FolderOpen className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {folderData.files.length === 0
                ? `No files in ${folderData.name} yet`
                : `No files match "${searchQuery}"`}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Compress or convert files in this category and they will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 shadow-xs">
            {displayedFiles.map((item) => {
              const pct =
                item.originalSize > 0
                  ? Math.max(0, Math.round(((item.savedBytes || 0) / item.originalSize) * 100))
                  : 0;

              return (
                <div
                  key={item.id}
                  onClick={() => setDetailItem(item)}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          item.operationType === 'compress'
                            ? 'bg-orange-100 text-[#f24e1e]'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {item.operationType}
                      </span>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {item.fileName}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {item.inputFormat} → {item.outputFormat}
                      </span>
                      <span>•</span>
                      <span>{formatBytes(item.originalSize || 0)}</span>
                      <span>→</span>
                      <span className="font-semibold text-emerald-600">
                        {formatBytes(item.outputSize || 0)}
                      </span>
                      {pct > 0 && (
                        <span className="bg-emerald-100 text-emerald-700 font-semibold px-1.5 py-0.5 rounded text-[10.5px]">
                          -{pct}% saved
                        </span>
                      )}
                      <span>•</span>
                      <span className="text-slate-400">
                        {new Date(item.createdAtMs).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {(item.storagePath || item.downloadUrl) && (
                      <button
                        type="button"
                        onClick={() => downloadCloudFile(item).catch((err) => setError(err.message))}
                        className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold px-2.5 py-1.5 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#f24e1e]" />
                        <span>Download</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, item)}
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
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">File Details</h3>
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
                <dt className="text-slate-400">Filename</dt>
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
                <dt className="text-slate-400">Processed Date</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                  {new Date(detailItem.createdAtMs).toLocaleString()}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </PageShell>
  );
}
