import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileArchive,
  FilePlus2,
  FolderPlus,
  Download,
  Trash2,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { setPendingQuickDropFiles } from '../services/quickdrop';
import { auth } from '../config/firebase';
import DownloadAuthModal, { useDownloadGate } from './DownloadAuthModal';
import ProcessingProgressCard from './ProcessingProgressCard';
import QuotaStatusBar from './QuotaStatusBar';
import { saveOperationWithCloudFile } from '../services/firestoreHistory';
import { createZipClient, formatBytes } from '../services/clientProcessor';

async function readEntryFiles(entry, prefix = '') {
  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file(
        (file) => resolve([{ file, relativePath: `${prefix}${file.name}` }]),
        () => resolve([])
      );
    });
  }
  if (entry.isDirectory) {
    const reader = entry.createReader();
    const entries = await new Promise((resolve) => {
      const all = [];
      const readBatch = () => {
        reader.readEntries(
          (batch) => {
            if (!batch.length) resolve(all);
            else {
              all.push(...batch);
              readBatch();
            }
          },
          () => resolve(all)
        );
      };
      readBatch();
    });
    const nested = await Promise.all(
      entries.map((child) => readEntryFiles(child, `${prefix}${entry.name}/`))
    );
    return nested.flat();
  }
  return [];
}

export default function ZipCreatorSection() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const resultUrlRef = useRef(null);

  const [entries, setEntries] = useState([]);
  const [archiveName, setArchiveName] = useState('compressor-archive.zip');
  const [isDragging, setIsDragging] = useState(false);
  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const {
    pendingDownload,
    authModalOpen,
    requestDownload,
    resumePendingDownload,
    closeAuthModal,
  } = useDownloadGate(user, setError);

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const appendEntries = (newList) => {
    setError('');
    setResult(null);
    const mapped = newList.map((item) => {
      const file = item.file || item;
      const relativePath = item.relativePath || file.webkitRelativePath || file.name;
      return {
        id: `${relativePath}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        relativePath,
        size: file.size,
        included: true,
      };
    });
    setEntries((prev) => [...prev, ...mapped]);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    const items = e.dataTransfer?.items;
    if (items && items.length && items[0].webkitGetAsEntry) {
      const collected = [];
      for (const item of Array.from(items)) {
        const entry = item.webkitGetAsEntry();
        if (entry) {
          const files = await readEntryFiles(entry);
          collected.push(...files);
        }
      }
      if (collected.length) {
        appendEntries(collected);
        return;
      }
    }
    if (e.dataTransfer?.files?.length) {
      appendEntries(Array.from(e.dataTransfer.files));
    }
  };

  const toggleInclude = (id) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, included: !e.included } : e))
    );
  };

  const removeEntry = (id) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleCreateZip = async () => {
    const selected = entries.filter((e) => e.included);
    if (!selected.length) {
      setError('Select at least one file to include in the ZIP archive.');
      return;
    }

    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }

    setCreating(true);
    setProgress(0);
    setError('');
    setResult(null);

    try {
      const res = await createZipClient(selected, archiveName, (pct) => setProgress(pct));
      resultUrlRef.current = res.downloadUrl;
      setResult(res);
      setCreating(false);

      if (user?.uid && res.blob) {
        saveOperationWithCloudFile(user.uid, {
          ...res,
          operationType: 'compression',
          inputFormat: 'FILES',
          outputFormat: 'ZIP',
        }).catch(() => {});
      }
    } catch (err) {
      setError(err.message || 'Failed to create ZIP archive.');
    } finally {
      setCreating(false);
    }
  };

  const includedCount = entries.filter((e) => e.included).length;

  return (
    <section className="relative z-20 w-full max-w-[780px] mx-auto px-4 sm:px-6">
      <div className="bg-[#e8f1fc] dark:bg-slate-900/90 border border-[#d6e5f8] dark:border-slate-700 rounded-[18px] p-3 sm:p-3.5 shadow-[0_8px_30px_rgba(37,99,235,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-0.5">
          <span className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11.5px] font-semibold px-3 py-1.5 rounded-full border border-slate-200/90 dark:border-slate-700 shadow-xs">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>100% Local In-Browser ZIP Archiver</span>
          </span>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setEntries([]);
                setResult(null);
                setError('');
              }}
              className="text-xs font-semibold text-slate-500 hover:text-red-500 px-2 py-1"
            >
              Clear ({entries.length})
            </button>
          )}
        </div>

        <QuotaStatusBar
          uploadedCount={entries.length}
          succeededCount={result ? 1 : null}
          failedCount={error && !result ? 1 : null}
        />

        <div className="bg-white dark:bg-slate-950 rounded-[12px] border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-3 space-y-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-[9px] border-[1.5px] border-dashed py-8 px-4 text-center transition-colors ${
              isDragging
                ? 'border-[#f24e1e] bg-orange-50/40'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <FileArchive className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2.5" />
            <h2 className="text-[15px] font-bold text-slate-800 dark:text-slate-100">
              Drag and drop files or nested folders to archive
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Preserves folder structure and compresses with DEFLATE
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#f8572a] to-[#ea4315] text-white text-xs font-semibold px-4 py-2 shadow-sm"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Select Files</span>
              </button>
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2"
              >
                <FolderPlus className="w-4 h-4 text-[#f24e1e]" />
                <span>Select Folder</span>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) appendEntries(Array.from(e.target.files));
                e.target.value = '';
              }}
            />
            <input
              ref={folderInputRef}
              type="file"
              webkitdirectory=""
              directory=""
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) appendEntries(Array.from(e.target.files));
                e.target.value = '';
              }}
            />
          </div>

          {entries.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <ul className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1">
                {entries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-lg px-3 py-2 text-xs"
                  >
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.included}
                        onChange={() => toggleInclude(entry.id)}
                        className="accent-[#f24e1e]"
                      />
                      <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {entry.relativePath}
                      </span>
                      <span className="text-slate-400 shrink-0">{formatBytes(entry.size)}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => removeEntry(entry.id)}
                      className="p-1 text-slate-400 hover:text-red-500"
                      aria-label={`Remove ${entry.relativePath}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900 rounded-xl p-3 border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                    ZIP Name:
                  </label>
                  <input
                    type="text"
                    value={archiveName}
                    onChange={(e) => setArchiveName(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#f24e1e]"
                  />
                </div>

                <button
                  type="button"
                  disabled={creating || includedCount === 0}
                  onClick={handleCreateZip}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#f8572a] to-[#ea4315] text-white text-xs font-semibold px-4 py-2 shadow-sm disabled:opacity-60"
                >
                  {creating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating ({progress}%)</span>
                    </>
                  ) : (
                    <>
                      <FileArchive className="w-3.5 h-3.5" />
                      <span>Create ZIP ({includedCount})</span>
                    </>
                  )}
                </button>
              </div>

              {(creating || result) && (
                <ProcessingProgressCard
                  isProcessing={creating}
                  isCompleted={!creating && Boolean(result)}
                  operationType="compress"
                  progress={creating ? progress : 100}
                  stage={creating ? 'Optimizing' : 'Completed'}
                  currentFileName={result?.processedName || archiveName}
                  summary={
                    result
                      ? {
                          totalOriginalSize: result.originalSize,
                          totalFinalSize: result.finalSize,
                          spaceSaved: Math.max(0, (result.originalSize || 0) - (result.finalSize || 0)),
                          percentage: result.percentage || 0,
                        }
                      : null
                  }
                />
              )}
            </div>
          )}

          {error && <p className="text-center text-xs font-medium text-red-500">{error}</p>}

          {result && (
            <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900 p-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{result.processedName}</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {formatBytes(result.originalSize)} → {formatBytes(result.finalSize)}{' '}
                  {result.percentage > 0 ? `(-${result.percentage}% saved)` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {result.blob && (
                  <button
                    type="button"
                    onClick={() => {
                      const f = new File([result.blob], result.processedName || 'archive.zip', {
                        type: result.blob.type || 'application/zip',
                      });
                      setPendingQuickDropFiles([f]);
                      navigate('/quickdrop');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 dark:border-orange-800/60 bg-orange-50 dark:bg-orange-950/30 text-[#F4511E] text-xs font-semibold px-3 py-1.5 hover:bg-orange-100/80 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send with QuickDrop</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => requestDownload(result.downloadUrl, result.processedName)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold px-3 py-1.5 text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#f24e1e]" />
                  <span>Download ZIP</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      <DownloadAuthModal
        isOpen={authModalOpen}
        pendingDownload={pendingDownload}
        onClose={closeAuthModal}
        onAuthenticated={(saveToCloud, authUser) => {
          resumePendingDownload(saveToCloud, authUser);
          const uid = auth?.currentUser?.uid || authUser?.uid || authUser?.user?.uid || user?.uid;
          if (
            saveToCloud &&
            uid &&
            result?.blob &&
            result.cloudStatus !== 'saved' &&
            result.cloudStatus !== 'uploading'
          ) {
            setResult((prev) =>
              prev ? { ...prev, cloudStatus: 'uploading', cloudError: '' } : prev
            );
            saveOperationWithCloudFile(uid, {
              ...result,
              operationType: 'compression',
              inputFormat: 'FILES',
              outputFormat: 'ZIP',
            })
              .then((cloudRes) => {
                setResult((prev) =>
                  prev
                    ? {
                        ...prev,
                        cloudStatus: cloudRes.ok ? 'saved' : 'failed',
                        cloudError: cloudRes.ok ? '' : cloudRes.error || 'Cloud save failed.',
                      }
                    : prev
                );
                if (!cloudRes.ok && cloudRes.error) {
                  setError(cloudRes.error);
                }
              })
              .catch((err) => {
                const msg = err?.message || 'Cloud save failed.';
                setResult((prev) =>
                  prev ? { ...prev, cloudStatus: 'failed', cloudError: msg } : prev
                );
                setError(msg);
              });
          }
        }}
      />
    </section>
  );
}
