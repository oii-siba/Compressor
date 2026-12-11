import React, { useEffect, useRef, useState } from 'react';
import {
  CloudUpload,
  FilePlus2,
  Download,
  Trash2,
  X,
  Loader2,
  Sparkles,
  Cloud,
  FileText,
  ArrowRight,
  CheckCircle2,
  Sliders,
  ChevronDown,
  FileArchive,
  Square,
  RotateCcw,
  Crown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import PremiumLockModal from './PremiumLockModal';
import QuotaStatusBar from './QuotaStatusBar';
import { apiRequest } from '../services/api';
import { saveProcessingHistory } from '../services/firestoreHistory';
import {
  bundleBlobsAsZip,
  compressPdfClient,
  createZipClient,
  formatBytes,
  imagesToPdfClient,
  processImageClient,
  renderPdfFirstPageThumb,
} from '../services/clientProcessor';

const MAX_FILES = 10;
const IMAGE_EXTS = new Set(['JPG', 'JPEG', 'PNG', 'WEBP', 'AVIF']);
const BLOCKED_EXTS = new Set(['EXE', 'BAT', 'CMD', 'SH', 'MSI', 'DLL', 'COM', 'PS1']);

export default function UploadSection({
  initialOperation = 'compress',
  initialTargetFormat = 'webp',
}) {
  const { user, membership, isPro, checkQuota, recordUsage, refreshMembership } = useAuth();
  const { settings, setSettings } = useSettings();
  const maxBatchFiles = membership?.limits?.maxBatchFiles || 10;
  const maxAllowedMb = membership?.limits?.maxFileSizeMb || settings.maxFileSizeMb || 25;
  const [lockModal, setLockModal] = useState({ open: false, feature: '', description: '' });
  const fileInputRef = useRef(null);
  const optionsRef = useRef(null);
  const previewUrlsRef = useRef([]);
  const resultUrlsRef = useRef([]);
  const cancelRef = useRef(false);

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      resultUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const [isDragging, setIsDragging] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [operation, setOperation] = useState(initialOperation);
  const [targetFormat, setTargetFormat] = useState(initialTargetFormat);
  const [bundleZip, setBundleZip] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [zipAllUrl, setZipAllUrl] = useState(null);

  const [showCloudModal, setShowCloudModal] = useState(false);
  const [cloudIntegrations, setCloudIntegrations] = useState({
    googleDrive: false,
    dropbox: false,
  });

  useEffect(() => {
    setOperation(initialOperation);
  }, [initialOperation]);

  useEffect(() => {
    setTargetFormat(initialTargetFormat);
  }, [initialTargetFormat]);

  useEffect(() => {
    const onOutside = (e) => {
      if (optionsRef.current && !optionsRef.current.contains(e.target)) {
        setShowOptions(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const openCloudImport = async () => {
    setShowCloudModal(true);
    try {
      const health = await apiRequest('/api/health');
      if (health.integrations) {
        setCloudIntegrations(health.integrations);
      }
    } catch {
      // Keep default false
    }
  };

  const addFiles = async (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    setErrorMsg('');
    setResults([]);
    setZipAllUrl(null);

    const availableSlots = maxBatchFiles - selectedFiles.length;
    if (availableSlots <= 0) {
      const msg = `Maximum of ${maxBatchFiles} files allowed at once on your ${isPro ? 'Pro' : 'Free'} plan.`;
      setErrorMsg(msg);
      if (!isPro) {
        setLockModal({
          open: true,
          feature: 'Batch Processing (up to 50 files)',
          description: msg,
        });
      }
      return;
    }

    const maxBytes = maxAllowedMb * 1024 * 1024;
    const remainingToday = membership?.usage?.remainingToday ?? 20;
    const accepted = [];
    const warnings = [];

    if (!isPro && remainingToday <= 0) {
      const msg = 'Daily Free quota reached (0/20 remaining). Upgrade to Lifetime Pro or wait for your next slot.';
      setErrorMsg(msg);
      setLockModal({
        open: true,
        feature: 'Rolling 24-Hour Quota',
        description: msg,
      });
      return;
    }

    for (const file of incoming.slice(0, availableSlots)) {
      const ext = file.name.includes('.') ? file.name.split('.').pop().toUpperCase() : 'FILE';
      if (BLOCKED_EXTS.has(ext)) {
        warnings.push(`${file.name} has an unsupported executable format (.${ext.toLowerCase()}) and was skipped.`);
        continue;
      }
      if (file.size === 0) {
        warnings.push(`${file.name} is empty (0 bytes) and was skipped.`);
        continue;
      }
      if (file.size > maxBytes) {
        warnings.push(`${file.name} exceeds ${maxAllowedMb}MB limit.`);
        if (!isPro) {
          setLockModal({
            open: true,
            feature: '100 MB File Size Limit',
            description: `${file.name} exceeds the ${maxAllowedMb} MB Free limit. Lifetime Pro supports up to 100 MB per file.`,
          });
        }
        continue;
      }

      const isImage = file.type.startsWith('image/');
      const previewUrl = isImage ? URL.createObjectURL(file) : null;
      if (previewUrl) previewUrlsRef.current.push(previewUrl);

      accepted.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        name: file.name,
        ext,
        size: file.size,
        previewUrl,
      });
    }

    if (incoming.length > availableSlots) {
      const msg = `Limit is ${maxBatchFiles} files at once on your ${isPro ? 'Pro' : 'Free'} plan.`;
      warnings.push(msg);
      if (!isPro) {
        setLockModal({
          open: true,
          feature: 'Batch Processing (up to 50 files)',
          description: `${msg} Upgrade to Lifetime Pro to process up to 50 files per batch.`,
        });
      }
    }
    if (warnings.length) {
      setErrorMsg(warnings.join(' '));
    }

    if (!isPro && selectedFiles.length + accepted.length > remainingToday) {
      warnings.push(
        `You have ${remainingToday} processing unit(s) remaining in your 24h quota, so only up to ${remainingToday} file(s) can be processed.`
      );
    }

    if (!accepted.length) return;
    setSelectedFiles((prev) => [...prev, ...accepted]);

    // Generate PDF first-page thumbnails asynchronously
    for (const entry of accepted) {
      if (entry.ext === 'PDF') {
        renderPdfFirstPageThumb(entry.file)
          .then(({ thumbUrl }) => {
            setSelectedFiles((prev) =>
              prev.map((item) =>
                item.id === entry.id ? { ...item, previewUrl: thumbUrl } : item
              )
            );
          })
          .catch(() => {});
      }
    }
  };

  const removeSelected = (id) => {
    setSelectedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
    setErrorMsg('');
  };

  const clearQueue = () => {
    selectedFiles.forEach((f) => {
      if (f.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(f.previewUrl);
    });
    resultUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    resultUrlsRef.current = [];
    setSelectedFiles([]);
    setResults([]);
    setZipAllUrl(null);
    setProgress(0);
    setErrorMsg('');
  };

  const handleProcess = async () => {
    if (!selectedFiles.length || processing) return;
    cancelRef.current = false;
    const runOperationId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    resultUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    resultUrlsRef.current = [];

    setProcessing(true);
    setProgress(5);
    setErrorMsg('');
    setResults([]);
    setZipAllUrl(null);

    const maxSingleFileBytes = selectedFiles.reduce((m, f) => Math.max(m, f.size || 0), 0);
    try {
      await checkQuota({
        count: selectedFiles.length,
        maxSingleFileBytes,
        operationType: operation === 'compress' ? 'compression' : 'conversion',
      });
    } catch (quotaErr) {
      setProcessing(false);
      setProgress(0);
      setErrorMsg(quotaErr.message || 'Plan limit reached.');
      if (!isPro && quotaErr.code) {
        setLockModal({
          open: true,
          feature: quotaErr.feature || 'Daily Quota / Batch Limit',
          description: quotaErr.message,
        });
      }
      return;
    }

    try {
      let processedFiles = [];

      if (operation === 'compress') {
        if (bundleZip && selectedFiles.length > 1) {
          const zipped = await createZipClient(
            selectedFiles.map((s) => s.file),
            'compressed-archive.zip',
            (pct) => setProgress(pct)
          );
          resultUrlsRef.current.push(zipped.downloadUrl);
          processedFiles = [zipped];
        } else {
          for (let i = 0; i < selectedFiles.length; i++) {
            if (cancelRef.current) break;
            const entry = selectedFiles[i];
            try {
              let res;
              if (IMAGE_EXTS.has(entry.ext)) {
                res = await processImageClient(entry.file, {
                  ...settings,
                  outputFormat: settings.defaultOutputFormat || 'original',
                  isConversion: false,
                });
              } else if (entry.ext === 'PDF') {
                res = await compressPdfClient(entry.file, settings);
              } else {
                res = await createZipClient([entry.file], `${entry.name}.zip`);
              }
              resultUrlsRef.current.push(res.downloadUrl);
              processedFiles.push(res);
            } catch (fileErr) {
              processedFiles.push({
                originalName: entry.name,
                error: fileErr.message || 'Failed to process file.',
              });
            }
            setProgress(Math.round(((i + 1) / selectedFiles.length) * 100));
          }
        }
      } else {
        // Convert operation
        if (targetFormat === 'pdf') {
          const pdfRes = await imagesToPdfClient(
            selectedFiles.map((s) => s.file),
            { paperSize: 'fit', orientation: 'portrait', margin: 'small' }
          );
          resultUrlsRef.current.push(pdfRes.downloadUrl);
          processedFiles = [pdfRes];
          setProgress(100);
        } else if (targetFormat === 'zip') {
          const zipRes = await createZipClient(
            selectedFiles.map((s) => s.file),
            'converted-archive.zip',
            (pct) => setProgress(pct)
          );
          resultUrlsRef.current.push(zipRes.downloadUrl);
          processedFiles = [zipRes];
        } else {
          for (let i = 0; i < selectedFiles.length; i++) {
            if (cancelRef.current) break;
            const entry = selectedFiles[i];
            try {
              const res = await processImageClient(entry.file, {
                ...settings,
                targetFormat,
                isConversion: true,
              });
              resultUrlsRef.current.push(res.downloadUrl);
              processedFiles.push(res);
            } catch (fileErr) {
              processedFiles.push({
                originalName: entry.name,
                error: fileErr.message || 'Conversion failed.',
              });
            }
            setProgress(Math.round(((i + 1) / selectedFiles.length) * 100));
          }
        }
      }

      if (cancelRef.current) {
        setErrorMsg('Processing cancelled. Original files remain ready.');
      }

      setResults(processedFiles);

      const successful = processedFiles.filter((r) => !r.error && r.blob);
      if (successful.length > 0 && user) {
        const successBytes = successful.reduce((sum, item) => sum + (item.originalSize || 0), 0);
        const successMaxBytes = successful.reduce((m, item) => Math.max(m, item.originalSize || 0), 0);
        await recordUsage({
          operationId: runOperationId,
          count: successful.length,
          bytes: successBytes,
          maxSingleFileBytes: successMaxBytes,
          operationType: operation === 'compress' ? 'compression' : 'conversion',
          isBatch: successful.length > 1,
        }).catch((recErr) => {
          setErrorMsg((prev) => prev || recErr?.message || 'Unable to sync quota with server.');
          refreshMembership().catch(() => {});
        });
      }
      if (successful.length > 1) {
        const bundled = await bundleBlobsAsZip(successful, 'compressor-batch.zip');
        resultUrlsRef.current.push(bundled.downloadUrl);
        setZipAllUrl(bundled);
      }

      if (settings.autoDownload && successful.length > 0) {
        successful.forEach((item) => {
          const link = document.createElement('a');
          link.href = item.downloadUrl;
          link.download = item.processedName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        });
      }

      if (user?.uid) {
        for (const item of successful) {
          const inputExt = item.originalName?.includes('.')
            ? item.originalName.split('.').pop().toUpperCase()
            : 'FILE';
          await saveProcessingHistory(user.uid, {
            fileName: item.originalName,
            processedName: item.processedName,
            operationType: operation,
            inputFormat: inputExt,
            outputFormat: item.outputFormat,
            originalSize: item.originalSize,
            outputSize: item.finalSize,
            savedBytes: Math.max(0, item.spaceSaved),
            compressionPercentage: Math.max(0, item.percentage),
            status: 'completed',
            downloadUrl: null, // Local browser blob only
          });
        }
      }
    } catch (err) {
      setErrorMsg(err.message || 'Processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <section id="upload" className="relative z-20 w-full max-w-[780px] mx-auto px-4 sm:px-6">
      {/* Light-blue tinted outer upload panel */}
      <div className="bg-[#e8f1fc] dark:bg-slate-900/90 border border-[#d6e5f8] dark:border-slate-700 rounded-[18px] p-3 sm:p-3.5 shadow-[0_8px_30px_rgba(37,99,235,0.06)]">
        {/* Top-left controls: Compression Options & Cloud Import */}
        <div className="flex items-center justify-between gap-2 mb-2.5 px-0.5">
          <div className="flex items-center gap-2 relative" ref={optionsRef}>
            <button
              type="button"
              onClick={() => setShowOptions((prev) => !prev)}
              aria-expanded={showOptions}
              className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[12px] font-medium px-3 py-1.5 rounded-full border border-slate-200/90 dark:border-slate-700 shadow-sm transition-all active:scale-[0.98]"
            >
              <Sliders className="w-3.5 h-3.5 text-[#f24e1e]" />
              <span>Compression Options</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  showOptions ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={openCloudImport}
              className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[12px] font-medium px-3 py-1.5 rounded-full border border-slate-200/90 dark:border-slate-700 shadow-sm transition-all active:scale-[0.98]"
            >
              <CloudUpload className="w-3.5 h-3.5 text-slate-500" />
              <span>Cloud Import</span>
            </button>

            {showOptions && (
              <div className="absolute left-0 top-10 z-40 w-[290px] sm:w-[320px] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl p-4 space-y-3.5 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Compression Options
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowOptions(false)}
                    className="text-slate-400 hover:text-slate-600 p-0.5"
                    aria-label="Close compression options"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div>
                  <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Compression Preset
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'low', label: 'Low' },
                      { id: 'balanced', label: 'Medium' },
                      { id: 'high', label: 'High' },
                    ].map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() =>
                          setSettings((p) => ({ ...p, compressionLevel: lvl.id }))
                        }
                        className={`py-1.5 rounded-lg text-[11.5px] font-semibold border ${
                          settings.compressionLevel === lvl.id
                            ? 'border-[#f24e1e] bg-orange-50 text-[#f24e1e]'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label
                      htmlFor="quick-quality"
                      className="font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
                    >
                      <span>Compression Quality</span>
                      {!isPro && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-orange-100 text-[#f24e1e]">
                          <Crown className="w-2.5 h-2.5" /> PRO
                        </span>
                      )}
                    </label>
                    <span className="font-bold text-[#f24e1e]">{settings.quality}%</span>
                  </div>
                  <input
                    id="quick-quality"
                    type="range"
                    min="20"
                    max="95"
                    step="5"
                    value={settings.quality}
                    onChange={(e) => {
                      if (!isPro) {
                        setLockModal({
                          open: true,
                          feature: 'Custom Compression Quality',
                          description:
                            'Free users can use Low, Medium, and High presets. Upgrade to Lifetime Pro for fine-grained quality control.',
                        });
                        return;
                      }
                      setSettings((prev) => ({ ...prev, quality: Number(e.target.value) }));
                    }}
                    className="w-full accent-[#f24e1e]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Output Format
                    </label>
                    <select
                      value={settings.defaultOutputFormat}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!isPro && val === 'avif') {
                          setLockModal({
                            open: true,
                            feature: 'AVIF Advanced Format',
                            description: 'AVIF compression & conversion is included in Lifetime Pro.',
                          });
                          return;
                        }
                        setSettings((prev) => ({ ...prev, defaultOutputFormat: val }));
                      }}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <option value="original">Original</option>
                      <option value="webp">WebP</option>
                      <option value="jpeg">JPEG</option>
                      <option value="png">PNG</option>
                      <option value="avif">AVIF {!isPro ? '(Pro)' : ''}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                      <span>Max Width</span>
                      {!isPro && (
                        <span className="text-[9px] font-extrabold uppercase px-1 py-0.5 rounded-full bg-orange-100 text-[#f24e1e]">
                          PRO
                        </span>
                      )}
                    </label>
                    <select
                      value={settings.maxWidth || ''}
                      onChange={(e) => {
                        if (!isPro && e.target.value) {
                          setLockModal({
                            open: true,
                            feature: 'Advanced Resolution Controls',
                            description:
                              'Custom width resizing is a Lifetime Pro feature ($6.99 one-time payment).',
                          });
                          return;
                        }
                        setSettings((prev) => ({
                          ...prev,
                          maxWidth: e.target.value ? Number(e.target.value) : null,
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <option value="">Original</option>
                      <option value="1920">1920px {!isPro ? '(Pro)' : ''}</option>
                      <option value="1280">1280px {!isPro ? '(Pro)' : ''}</option>
                      <option value="800">800px {!isPro ? '(Pro)' : ''}</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between pt-1 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Preserve Metadata
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.preserveMetadata}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, preserveMetadata: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#f24e1e]"
                  />
                </label>
              </div>
            )}
          </div>

          {selectedFiles.length > 0 && (
            <button
              type="button"
              onClick={clearQueue}
              className="text-[11.5px] font-semibold text-slate-500 hover:text-red-500 px-2 py-1 transition-colors"
            >
              Clear ({selectedFiles.length})
            </button>
          )}
        </div>

        <QuotaStatusBar
          uploadedCount={selectedFiles.length}
          succeededCount={results.length ? results.filter((r) => !r.error).length : null}
          failedCount={results.length ? results.filter((r) => r.error).length : null}
        />

        {/* Large white upload box */}
        <div className="bg-white dark:bg-slate-950 rounded-[12px] border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-2.5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
            }}
            className={`rounded-[9px] border-[1.5px] border-dashed transition-colors duration-150 flex flex-col items-center justify-center text-center px-4 ${
              selectedFiles.length > 0 ? 'py-5' : 'py-8 sm:py-10'
            } ${
              isDragging
                ? 'border-[#f24e1e] bg-orange-50/40 dark:bg-orange-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
            }`}
          >
            <CloudUpload
              className={`w-10 h-10 mb-2.5 transition-colors ${
                isDragging ? 'text-[#f24e1e]' : 'text-slate-300 dark:text-slate-600'
              }`}
              strokeWidth={1.6}
            />

            <h2 className="text-[15px] sm:text-[16px] font-bold text-slate-800 dark:text-slate-100 tracking-tight">
              Drag and drop your files to compress
            </h2>

            <p className="mt-1 text-[12px] sm:text-[12.5px] text-slate-400">
              Try it out with up to {maxBatchFiles} files at once, {maxAllowedMb}MB each
            </p>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#f8572a] to-[#ea4315] hover:from-[#ff6438] hover:to-[#dc3b0e] text-white text-[13px] font-semibold px-4 py-2.5 shadow-[0_4px_12px_rgba(234,67,21,0.32)] transition-all active:scale-[0.98]"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Select Files</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {selectedFiles.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 px-1 space-y-3">
              <ul className="space-y-2 max-h-[190px] overflow-y-auto pr-1">
                {selectedFiles.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-lg px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {entry.previewUrl ? (
                        <img
                          src={entry.previewUrl}
                          alt={entry.name}
                          className="w-9 h-9 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-md bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-slate-500" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {entry.name}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                          <span className="font-bold text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {entry.ext}
                          </span>
                          <span>{formatBytes(entry.size)}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeSelected(entry.id)}
                      aria-label={`Remove ${entry.name}`}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-md transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900 rounded-xl p-3 border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-lg bg-white dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setOperation('compress')}
                      className={`px-3 py-1.5 rounded-md text-[12px] font-semibold transition-all ${
                        operation === 'compress'
                          ? 'bg-[#f24e1e] text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Compress
                    </button>
                    <button
                      type="button"
                      onClick={() => setOperation('convert')}
                      className={`px-3 py-1.5 rounded-md text-[12px] font-semibold transition-all ${
                        operation === 'convert'
                          ? 'bg-[#f24e1e] text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Convert
                    </button>
                  </div>

                  {operation === 'compress' ? (
                    <div className="flex items-center gap-2 text-[12px] text-slate-600 dark:text-slate-300">
                      <button
                        type="button"
                        onClick={() => setShowOptions(true)}
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#f24e1e]"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>
                          {settings.quality}% •{' '}
                          {(settings.defaultOutputFormat || 'original').toUpperCase()}
                        </span>
                      </button>
                      {selectedFiles.length > 1 && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer ml-1">
                          <input
                            type="checkbox"
                            checked={bundleZip}
                            onChange={(e) => setBundleZip(e.target.checked)}
                            className="accent-[#f24e1e]"
                          />
                          <span>Bundle ZIP</span>
                        </label>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-[12px]">
                      <span className="text-slate-500">To:</span>
                      <select
                        value={targetFormat}
                        onChange={(e) => setTargetFormat(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[12px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <option value="webp">WebP</option>
                        <option value="png">PNG</option>
                        <option value="jpg">JPG</option>
                        <option value="avif">AVIF</option>
                        <option value="pdf">Images to PDF</option>
                        <option value="zip">ZIP Archive</option>
                      </select>
                    </div>
                  )}
                </div>

                {!processing ? (
                  <button
                    type="button"
                    onClick={handleProcess}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#f8572a] to-[#ea4315] hover:from-[#ff6438] hover:to-[#dc3b0e] text-white text-[12.5px] font-semibold px-4 py-2 shadow-sm transition-all"
                  >
                    <span>{operation === 'compress' ? 'Compress Now' : 'Convert Now'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 text-white text-[12.5px] font-semibold px-4 py-2"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Cancel ({progress}%)</span>
                  </button>
                )}
              </div>

              {processing && (
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-[#f8572a] to-[#ec4899] h-full transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="mt-2.5 flex items-center justify-center gap-2 text-[12px] text-red-500 font-medium">
              <span>{errorMsg}</span>
              {selectedFiles.length > 0 && !processing && (
                <button
                  type="button"
                  onClick={handleProcess}
                  className="inline-flex items-center gap-1 text-slate-700 underline"
                >
                  <RotateCcw className="w-3 h-3" /> Retry
                </button>
              )}
            </div>
          )}

          {results.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 px-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-emerald-600">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Processed locally in browser</span>
                </div>
                {zipAllUrl && (
                  <a
                    href={zipAllUrl.downloadUrl}
                    download={zipAllUrl.name}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white dark:text-slate-900 text-white text-[11.5px] font-semibold px-3 py-1.5"
                  >
                    <FileArchive className="w-3.5 h-3.5" />
                    <span>Download All (ZIP)</span>
                  </a>
                )}
              </div>

              <ul className="space-y-2">
                {results.map((res, idx) => (
                  <li
                    key={`${res.originalName}-${idx}`}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2 border ${
                      res.error
                        ? 'bg-red-50/50 border-red-200'
                        : 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-900'
                    }`}
                  >
                    {res.error ? (
                      <div className="text-xs text-red-600 font-medium">
                        {res.originalName}: {res.error}
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {res.processedName}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                            <span>{formatBytes(res.originalSize)}</span>
                            <span>→</span>
                            <span className="font-semibold text-emerald-600">
                              {formatBytes(res.finalSize)}
                            </span>
                            {res.isLarger ? (
                              <span className="bg-amber-100 text-amber-800 font-semibold px-1.5 py-0.5 rounded text-[10px]">
                                +{Math.abs(res.percentage)}% larger
                              </span>
                            ) : res.percentage > 0 ? (
                              <span className="bg-emerald-100 text-emerald-700 font-semibold px-1.5 py-0.5 rounded text-[10px]">
                                Saved {formatBytes(res.spaceSaved)} (-{res.percentage}%)
                              </span>
                            ) : (
                              <span className="bg-slate-200 text-slate-600 font-medium px-1.5 py-0.5 rounded text-[10px]">
                                0% change
                              </span>
                            )}
                            <span className="bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold px-1.5 py-0.5 rounded text-[10px]">
                              {res.outputFormat}
                            </span>
                          </div>
                          {res.notice && (
                            <p className="text-[10.5px] text-amber-700 mt-0.5">{res.notice}</p>
                          )}
                        </div>

                        <a
                          href={res.downloadUrl}
                          download={res.processedName}
                          className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-[12px] font-semibold px-3 py-1.5 rounded-lg shadow-xs transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 text-[#f24e1e]" />
                          <span>Download</span>
                        </a>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <p className="mt-2.5 text-center text-[11px] text-slate-500/85 dark:text-slate-400">
          100% client-side processing in your browser. Your files never leave your device.
        </p>
      </div>

      {/* Cloud Import Modal */}
      {showCloudModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowCloudModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-sm p-5 sm:p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowCloudModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close cloud import modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <Cloud className="w-6 h-6" />
            </div>

            <div className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full mb-2">
              <Sparkles className="w-3 h-3" />
              <span>COMING SOON</span>
            </div>

            <h3 className="text-[16px] font-bold text-slate-800 dark:text-slate-100">
              Cloud Import – Coming Soon
            </h3>
            <p className="mt-1.5 text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Google Drive and Dropbox API credentials are not configured yet. Please select or drag
              files directly from your device.
            </p>

            <div className="mt-4 space-y-2 text-left">
              {[
                { name: 'Google Drive', enabled: cloudIntegrations.googleDrive },
                { name: 'Dropbox', enabled: cloudIntegrations.dropbox },
              ].map((provider) => (
                <div
                  key={provider.name}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 opacity-75"
                >
                  <span className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                    {provider.name}
                  </span>
                  <span className="text-[10.5px] font-semibold text-slate-500 bg-slate-200/70 dark:bg-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full">
                    {provider.enabled ? 'Ready' : 'Coming Soon'}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowCloudModal(false)}
              className="mt-5 w-full rounded-xl bg-slate-900 dark:bg-white dark:text-slate-900 hover:bg-slate-800 text-white text-[13px] font-semibold py-2.5 transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
      <PremiumLockModal
        isOpen={lockModal.open}
        onClose={() => setLockModal((p) => ({ ...p, open: false }))}
        featureName={lockModal.feature}
        description={lockModal.description}
      />
    </section>
  );
}
