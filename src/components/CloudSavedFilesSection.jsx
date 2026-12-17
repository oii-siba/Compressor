import React, { useMemo, useState } from 'react';
import {
  Cloud,
  Download,
  FileText,
  HardDrive,
  Loader2,
  Search,
  Trash2,
} from 'lucide-react';
import { downloadCloudFile } from '../services/cloudStorage';
import { categorizeOperation } from '../utils/folderCategories';
import { formatBytes } from '../utils/compressFile';

const CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'images', label: 'Images' },
  { id: 'documents', label: 'Documents' },
  { id: 'videos', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
  { id: 'archives', label: 'Archives' },
];

const PAGE_SIZE = 12;

export default function CloudSavedFilesSection({
  operations = [],
  loading = false,
  onDeleteOperation,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [downloadingId, setDownloadingId] = useState(null);
  const [deletingItem, setDeletingItem] = useState(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null);
  const [actionError, setActionError] = useState('');

  const cloudBytesUsed = useMemo(
    () =>
      operations.reduce(
        (sum, op) => (op.storagePath || op.cloudSaved ? sum + (Number(op.outputSize) || 0) : sum),
        0
      ),
    [operations]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = operations.filter((op) => {
      if (q) {
        const name = (op.processedName || op.fileName || '').toLowerCase();
        if (!name.includes(q)) return false;
      }
      if (category !== 'all') {
        if (categorizeOperation(op) !== category) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return (a.createdAtMs || 0) - (b.createdAtMs || 0);
      if (sortBy === 'name') {
        return (a.processedName || a.fileName || '').localeCompare(
          b.processedName || b.fileName || ''
        );
      }
      if (sortBy === 'size') return (b.outputSize || 0) - (a.outputSize || 0);
      return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    });
  }, [operations, searchQuery, category, sortBy]);

  const visible = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const handleDownload = async (item) => {
    setActionError('');
    setDownloadingId(item.id);
    try {
      await downloadCloudFile(item);
    } catch (err) {
      setActionError(err?.message || 'Unable to download file from cloud storage.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteItem) return;
    setActionError('');
    setDeletingItem(confirmDeleteItem.id);
    try {
      await onDeleteOperation?.(confirmDeleteItem);
      setConfirmDeleteItem(null);
    } catch (err) {
      setActionError(err?.message || 'Unable to delete file.');
    } finally {
      setDeletingItem(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#f24e1e]" />
            <span>Saved Cloud Files</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Access and download your processed files from any device
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <HardDrive className="w-3.5 h-3.5 text-[#f24e1e]" />
          <span>Cloud Storage Used: {formatBytes(cloudBytesUsed)}</span>
        </div>
      </div>

      {/* Search, Category Filter & Sort */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search saved files by name..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#f24e1e]"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort saved files"
            className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
            <option value="name">Sort: Filename (A–Z)</option>
            <option value="size">Sort: File Size</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setCategory(tab.id);
                setVisibleCount(PAGE_SIZE);
              }}
              className={`px-3 py-1 rounded-full text-[11.5px] font-semibold border transition-colors cursor-pointer ${
                category === tab.id
                  ? 'bg-gradient-to-r from-[#FF6D00] to-[#F4511E] border-[#F4511E] text-white'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#F4511E]/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
        >
          {actionError}
        </div>
      )}

      {/* File List */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#f24e1e]" />
            <span>Loading your cloud file history...</span>
          </div>
        ) : visible.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <Cloud className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {operations.length === 0
                ? 'No saved cloud files yet'
                : 'No files match your search or filter'}
            </p>
            <p className="text-xs text-slate-400">
              {operations.length === 0
                ? 'Compress or convert a file while signed in to save it permanently to your cloud history.'
                : 'Try clearing your search or switching category tabs.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((item) => {
              const hasCloudFile = Boolean(item.storagePath || item.downloadUrl);
              const isDownloading = downloadingId === item.id;
              const isDeleting = deletingItem === item.id;
              const opLabel =
                item.operationType === 'conversion' || item.operationType === 'convert'
                  ? 'Conversion'
                  : 'Compression';

              return (
                <li
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-950/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-[#f24e1e] flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs sm:text-[13px] font-bold text-slate-800 dark:text-slate-100 truncate max-w-[240px] sm:max-w-[360px]">
                          {item.processedName || item.fileName}
                        </p>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {item.outputFormat || 'FILE'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                          {opLabel}
                        </span>
                        {hasCloudFile ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">
                            <Cloud className="w-2.5 h-2.5" />
                            <span>Saved Permanently</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500">
                            History Only
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 mt-1">
                        <span>{formatBytes(item.originalSize)}</span>
                        <span>→</span>
                        <span className="font-semibold text-emerald-600">
                          {formatBytes(item.outputSize)}
                        </span>
                        {item.savedBytes > 0 && (
                          <span className="text-emerald-700 font-medium">
                            (Saved {formatBytes(item.savedBytes)}
                            {item.compressionPercentage > 0
                              ? `, -${item.compressionPercentage}%`
                              : ''}
                            )
                          </span>
                        )}
                        <span>•</span>
                        <span>
                          {item.createdAtMs
                            ? new Date(item.createdAtMs).toLocaleString()
                            : 'Recently'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {hasCloudFile && (
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => handleDownload(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold px-3 py-1.5 shadow-2xs transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {isDownloading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f24e1e]" />
                        ) : (
                          <Download className="w-3.5 h-3.5 text-[#f24e1e]" />
                        )}
                        <span>{isDownloading ? 'Downloading...' : 'Download'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => setConfirmDeleteItem(item)}
                      aria-label={`Delete ${item.processedName || item.fileName}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 text-red-600 text-xs font-semibold px-2.5 py-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {hasMore && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            Load More ({filtered.length - visibleCount} remaining)
          </button>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeleteItem(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-sm p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Delete Saved File Permanently?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                This will permanently remove{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {confirmDeleteItem.processedName || confirmDeleteItem.fileName}
                </strong>{' '}
                from your cloud storage and history across all devices.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingItem)}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {deletingItem && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
