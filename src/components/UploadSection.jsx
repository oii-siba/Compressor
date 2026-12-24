import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { setPendingQuickDropFiles } from '../services/quickdrop';
import { auth } from '../config/firebase';
import { useSettings } from '../context/SettingsContext';
import DownloadAuthModal, { useDownloadGate } from './DownloadAuthModal';
import CloudImportModal from './CloudImportModal';
import ProcessingProgressCard from './ProcessingProgressCard';
import TargetSizeControl, { computeTargetBytes } from './TargetSizeControl';
import QuotaStatusBar from './QuotaStatusBar';
import { apiRequest } from '../services/api';
import { saveOperationWithCloudFile } from '../services/firestoreHistory';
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
  const { user } = useAuth();
  const { settings, setSettings } = useSettings();
  const navigate = useNavigate();
  const maxBatchFiles = 50;
  const maxAllowedMb = settings.maxFileSizeMb || 100;
  const [errorMsg, setErrorMsg] = useState('');
  const {
    pendingDownload,
    authModalOpen,
    requestDownload,
    resumePendingDownload,
    closeAuthModal,
  } = useDownloadGate(user, setErrorMsg);
  const fileInputRef = useRef(null);
  const optionsRef = useRef(null);
  const previewUrlsRef = useRef([]);
  const resultUrlsRef = useRef([]);
  const cancelRef = useRef(false);
  const processingRef = useRef(false);
  const compressionControlsRef = useRef(null);
  const pendingScrollRef = useRef(false);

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
  const [targetMode, setTargetMode] = useState('individual'); // 'individual' | 'batch'
  const [targetSizeValue, setTargetSizeValue] = useState('');
  const [targetSizeUnit, setTargetSizeUnit] = useState('MB');

  const [processing, setProcessing] = useState(false);
  const [processStatus, setProcessStatus] = useState('idle');
  const [progress, setProgress] = useState(null);
  const [progressStage, setProgressStage] = useState('Preparing File');
  const [currentFileName, setCurrentFileName] = useState('');
  const [batchInfo, setBatchInfo] = useState(null);
  const [fileStatuses, setFileStatuses] = useState([]);
  const [results, setResults] = useState([]);
  const [zipAllUrl, setZipAllUrl] = useState(null);

  const [showCloudModal, setShowCloudModal] = useState(false);
  const [pendingCloudAuth, setPendingCloudAuth] = useState(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('cloud_auth') === '1') {
        const provider = params.get('cloud_provider') || 'google';
        const sessionId = params.get('cloud_session') || '';
        const error = params.get('cloud_error') || '';
        params.delete('cloud_auth');
        params.delete('cloud_provider');
        params.delete('cloud_session');
        params.delete('cloud_error');
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
        setPendingCloudAuth({ provider, sessionId, error });
        setShowCloudModal(true);
      }
    } catch {
      // Ignore malformed query string
    }
  }, []);

  useEffect(() => {
    setOperation(initialOperation);
  }, [initialOperation]);

  useEffect(() => {
    setTargetFormat(initialTargetFormat);
  }, [initialTargetFormat]);

  useEffect(() => {
    if (!pendingScrollRef.current || selectedFiles.length === 0) return;
    pendingScrollRef.current = false;
    const frameId = requestAnimationFrame(() => {
      compressionControlsRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
    return () => cancelAnimationFrame(frameId);
  }, [selectedFiles.length]);

  useEffect(() => {
    const onOutside = (e) => {
      if (optionsRef.current && !optionsRef.current.contains(e.target)) {
        setShowOptions(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const openCloudImport = () => {
    setShowCloudModal(true);
  };

  const addFiles = async (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    setErrorMsg('');
    setResults([]);
    setZipAllUrl(null);

    const availableSlots = maxBatchFiles - selectedFiles.length;
    if (availableSlots <= 0) {
      setErrorMsg(`Maximum of ${maxBatchFiles} files allowed at once per batch.`);
      return;
    }

    const maxBytes = maxAllowedMb * 1024 * 1024;
    const accepted = [];
    const warnings = [];
    const existingFingerprints = new Set(
      selectedFiles.map((f) => `${f.name}::${f.size}::${f.file?.lastModified || 0}`)
    );

    for (const file of incoming.slice(0, availableSlots)) {
      const fingerprint = `${file.name}::${file.size}::${file.lastModified || 0}`;
      if (existingFingerprints.has(fingerprint)) {
        warnings.push(`${file.name} is already in the queue and was skipped to avoid duplicates.`);
        continue;
      }
      existingFingerprints.add(fingerprint);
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
        targetValue: '',
        targetUnit: 'MB',
      });
    }

    if (incoming.length > availableSlots) {
      warnings.push(`Maximum of ${maxBatchFiles} files allowed at once per batch.`);
    }
    if (warnings.length) {
      setErrorMsg(warnings.join(' '));
    }

    if (!accepted.length) return false;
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
    return true;
  };

  const removeSelected = (id) => {
    setSelectedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
    setErrorMsg('');
  };

  const updateFileTarget = (id, patch) => {
    setSelectedFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const resolveFileTargetBytes = (entry, allFiles) => {
    if (operation !== 'compress' || bundleZip) return null;
    if (allFiles.length <= 1 || targetMode === 'individual') {
      return computeTargetBytes(entry.targetValue, entry.targetUnit);
    }
    const totalBatchBytes = computeTargetBytes(targetSizeValue, targetSizeUnit);
    if (!totalBatchBytes) return null;
    const totalOriginal = allFiles.reduce((sum, f) => sum + (f.size || 0), 0);
    if (totalOriginal <= 0) return null;
    if (totalBatchBytes >= totalOriginal) {
      return entry.size || totalBatchBytes;
    }

    // Proportional allocation with surplus redistribution from files smaller than their share
    const allocations = new Map();
    let remainingBudget = totalBatchBytes;
    let remainingFiles = [...allFiles];

    while (remainingFiles.length > 0) {
      const remTotal = remainingFiles.reduce((sum, f) => sum + (f.size || 0), 0) || 1;
      let cappedAny = false;
      const nextRemaining = [];
      for (const f of remainingFiles) {
        const share = Math.max(12 * 1024, Math.floor(((f.size || 0) / remTotal) * remainingBudget));
        if ((f.size || 0) <= share) {
          allocations.set(f.id, f.size || share);
          remainingBudget = Math.max(0, remainingBudget - (f.size || 0));
          cappedAny = true;
        } else {
          nextRemaining.push(f);
        }
      }
      if (!cappedAny) {
        for (const f of remainingFiles) {
          const share = Math.max(12 * 1024, Math.floor(((f.size || 0) / remTotal) * remainingBudget));
          allocations.set(f.id, share);
        }
        break;
      }
      remainingFiles = nextRemaining;
    }

    return allocations.get(entry.id) ?? Math.max(12 * 1024, Math.floor(((entry.size || 0) / totalOriginal) * totalBatchBytes));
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

  const uploadResultToCloud = async (targetUid, idx, item, opType) => {
    if (!targetUid || !item?.blob) return;
    setResults((prev) =>
      prev.map((r, i) =>
        i === idx ? { ...r, cloudStatus: 'uploading', cloudProgress: 0, cloudError: '' } : r
      )
    );
    const cloudRes = await saveOperationWithCloudFile(
      targetUid,
      { ...item, operationType: opType },
      (pct) => {
        setResults((prev) =>
          prev.map((r, i) => (i === idx ? { ...r, cloudProgress: pct } : r))
        );
      }
    );
    setResults((prev) =>
      prev.map((r, i) =>
        i === idx
          ? {
              ...r,
              cloudStatus: cloudRes.ok ? 'saved' : 'failed',
              cloudError: cloudRes.ok ? '' : cloudRes.error || 'Cloud save failed.',
              storagePath: cloudRes.storagePath || null,
            }
          : r
      )
    );
  };

  const handleProcess = async () => {
    if (!selectedFiles.length || processingRef.current || processing) return;
    processingRef.current = true;
    cancelRef.current = false;
    const runOperationId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    resultUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    resultUrlsRef.current = [];

    setProcessing(true);
    setProcessStatus('preparing');
    setProgress(selectedFiles.length > 1 ? 0 : null);
    setProgressStage('Preparing File');
    setCurrentFileName(selectedFiles[0]?.name || '');
    setBatchInfo({ current: 1, total: selectedFiles.length });
    setFileStatuses(
      selectedFiles.map((f) => ({
        name: f.name,
        status: 'pending',
        targetBytes: resolveFileTargetBytes(f, selectedFiles),
      }))
    );
    setErrorMsg('');
    setResults([]);
    setZipAllUrl(null);

    try {
      let processedFiles = [];

      if (operation === 'compress') {
        if (bundleZip && selectedFiles.length > 1) {
          setProgressStage('Optimizing');
          setCurrentFileName('compressed-archive.zip');
          const zipped = await createZipClient(
            selectedFiles.map((s) => s.file),
            'compressed-archive.zip',
            (pct) => setProgress(pct)
          );
          resultUrlsRef.current.push(zipped.downloadUrl);
          processedFiles = [zipped];
          setFileStatuses(selectedFiles.map((f) => ({ name: f.name, status: 'done' })));
        } else {
          for (let i = 0; i < selectedFiles.length; i++) {
            if (cancelRef.current) break;
            const entry = selectedFiles[i];
            setCurrentFileName(entry.name);
            setBatchInfo({ current: i + 1, total: selectedFiles.length });
            setProgressStage('Reading File');
            setFileStatuses((prev) =>
              prev.map((item, idx) => (idx === i ? { ...item, status: 'processing' } : item))
            );
            try {
              let res;
              setProgressStage('Optimizing');
              const targetBytes = resolveFileTargetBytes(entry, selectedFiles);
              if (IMAGE_EXTS.has(entry.ext)) {
                res = await processImageClient(entry.file, {
                  ...settings,
                  outputFormat: settings.defaultOutputFormat || 'original',
                  targetBytes,
                  isConversion: false,
                });
              } else if (entry.ext === 'PDF') {
                res = await compressPdfClient(entry.file, { ...settings, targetBytes });
              } else {
                res = await createZipClient([entry.file], `${entry.name}.zip`, (pct) => {
                  if (selectedFiles.length === 1) setProgress(pct);
                });
                if (targetBytes) {
                  res.targetBytes = targetBytes;
                  res.targetMet = res.blob.size <= targetBytes;
                  if (res.blob.size > targetBytes) {
                    res.notice = `ZIP archive compression is lossless and best-effort (${formatBytes(res.blob.size)}); exact target sizes (${formatBytes(targetBytes)}) are not guaranteed for this format.`;
                  }
                }
              }
              resultUrlsRef.current.push(res.downloadUrl);
              processedFiles.push({ ...res, sourceId: entry.id });
              setFileStatuses((prev) =>
                prev.map((item, idx) => (idx === i ? { ...item, status: 'done' } : item))
              );
            } catch (fileErr) {
              processedFiles.push({
                sourceId: entry.id,
                originalName: entry.name,
                error: fileErr.message || 'Failed to process file.',
              });
              setFileStatuses((prev) =>
                prev.map((item, idx) => (idx === i ? { ...item, status: 'error' } : item))
              );
            }
            if (selectedFiles.length > 1) {
              setProgress(Math.round(((i + 1) / selectedFiles.length) * 100));
            }
          }
        }
      } else {
        // Convert operation
        if (targetFormat === 'pdf') {
          setProgressStage('Processing');
          setCurrentFileName(
            selectedFiles.length > 1 ? `${selectedFiles.length} images → PDF` : selectedFiles[0]?.name
          );
          const pdfRes = await imagesToPdfClient(
            selectedFiles.map((s) => s.file),
            { paperSize: 'fit', orientation: 'portrait', margin: 'small' }
          );
          resultUrlsRef.current.push(pdfRes.downloadUrl);
          processedFiles = [pdfRes];
          setFileStatuses(selectedFiles.map((f) => ({ name: f.name, status: 'done' })));
          setProgress(100);
        } else if (targetFormat === 'zip') {
          setProgressStage('Optimizing');
          setCurrentFileName('converted-archive.zip');
          const zipRes = await createZipClient(
            selectedFiles.map((s) => s.file),
            'converted-archive.zip',
            (pct) => setProgress(pct)
          );
          resultUrlsRef.current.push(zipRes.downloadUrl);
          processedFiles = [zipRes];
          setFileStatuses(selectedFiles.map((f) => ({ name: f.name, status: 'done' })));
        } else {
          for (let i = 0; i < selectedFiles.length; i++) {
            if (cancelRef.current) break;
            const entry = selectedFiles[i];
            setCurrentFileName(entry.name);
            setBatchInfo({ current: i + 1, total: selectedFiles.length });
            setProgressStage('Processing');
            setFileStatuses((prev) =>
              prev.map((item, idx) => (idx === i ? { ...item, status: 'processing' } : item))
            );
            try {
              const res = await processImageClient(entry.file, {
                ...settings,
                targetFormat,
                isConversion: true,
              });
              resultUrlsRef.current.push(res.downloadUrl);
              processedFiles.push(res);
              setFileStatuses((prev) =>
                prev.map((item, idx) => (idx === i ? { ...item, status: 'done' } : item))
              );
            } catch (fileErr) {
              processedFiles.push({
                originalName: entry.name,
                error: fileErr.message || 'Conversion failed.',
              });
              setFileStatuses((prev) =>
                prev.map((item, idx) => (idx === i ? { ...item, status: 'error' } : item))
              );
            }
            if (selectedFiles.length > 1) {
              setProgress(Math.round(((i + 1) / selectedFiles.length) * 100));
            }
          }
        }
      }

      if (cancelRef.current) {
        setErrorMsg('Processing cancelled. Original files remain ready.');
        setProcessing(false);
        setProcessStatus('cancelled');
        setResults(processedFiles);
        return;
      }

      // Deduplicate by sourceId so each input file produces at most one output record
      const seenSourceIds = new Set();
      const uniqueProcessedFiles = processedFiles.filter((item) => {
        const key = item.sourceId || item.originalName;
        if (seenSourceIds.has(key)) return false;
        seenSourceIds.add(key);
        return true;
      });

      setProcessStatus('finalizing');
      setProgressStage('Finalizing');
      setResults(uniqueProcessedFiles);

      const successful = uniqueProcessedFiles.filter((r) => !r.error && r.blob);
      if (successful.length > 1) {
        const bundled = await bundleBlobsAsZip(successful, 'compressor-batch.zip');
        resultUrlsRef.current.push(bundled.downloadUrl);
        setZipAllUrl(bundled);
      }

      // Immediately transition UI out of active processing as soon as Blobs are ready
      setProcessing(false);
      if (successful.length > 0) {
        setProgressStage('Completed');
        setProgress(100);
        setProcessStatus('completed');
      } else {
        setProcessStatus('error');
      }

      if (settings.autoDownload && successful.length > 0) {
        if (user) {
          successful.forEach((item) => {
            const link = document.createElement('a');
            link.href = item.downloadUrl;
            link.download = item.processedName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          });
        } else {
          requestDownload(
            null,
            successful.length > 1
              ? `${successful.length} processed files`
              : successful[0].processedName,
            successful.map((item) => ({
              url: item.downloadUrl,
              fileName: item.processedName,
            }))
          );
        }
      }

      const activeUid = user?.uid || auth?.currentUser?.uid;
      if (activeUid && successful.length > 0) {
        // Upload processed files to Firebase Storage & save Firestore history
        await Promise.all(
          processedFiles.map((item, idx) =>
            !item.error && item.blob
              ? uploadResultToCloud(activeUid, idx, item, operation)
              : Promise.resolve()
          )
        );
      }
    } catch (err) {
      setErrorMsg(err.message || 'Processing failed.');
      setProcessStatus('error');
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  };

  return (
    <section id="upload" className="relative z-20 w-full max-w-[780px] mx-auto px-4 sm:px-6">
      {/* Light-blue tinted outer upload panel */}
      <div className="bg-[#e8f1fc] dark:bg-slate-900/90 border border-[#d6e5f8] dark:border-slate-700 rounded-[18px] p-3 sm:p-3.5 shadow-[0_8px_30px_rgba(37,99,235,0.06)]">
        {/* Top-left controls: Compression Options & Cloud Import */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-0.5">
          <div className="flex flex-wrap items-center gap-2 relative" ref={optionsRef}>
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
              <div className="absolute left-0 top-10 z-40 w-[calc(100vw-3rem)] max-w-[320px] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl p-4 space-y-3.5 text-left">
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
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, quality: Number(e.target.value) }))
                    }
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
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, defaultOutputFormat: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <option value="original">Original</option>
                      <option value="webp">WebP</option>
                      <option value="jpeg">JPEG</option>
                      <option value="png">PNG</option>
                      <option value="avif">AVIF</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      <span>Max Width</span>
                    </label>
                    <select
                      value={settings.maxWidth || ''}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          maxWidth: e.target.value ? Number(e.target.value) : null,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <option value="">Original</option>
                      <option value="1920">1920px</option>
                      <option value="1280">1280px</option>
                      <option value="800">800px</option>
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
                const picked = e.target.files;
                if (picked && picked.length > 0 && addFiles(picked)) {
                  pendingScrollRef.current = true;
                }
                e.target.value = '';
              }}
            />
          </div>

          {selectedFiles.length > 0 && (
            <div
              ref={compressionControlsRef}
              id="compression-controls"
              className="scroll-mt-24 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 px-1 space-y-3"
            >
              <ul className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {selectedFiles.map((entry) => {
                  const allocatedBytes =
                    selectedFiles.length > 1 && targetMode === 'batch' && operation === 'compress' && !bundleZip
                      ? resolveFileTargetBytes(entry, selectedFiles)
                      : null;
                  return (
                    <li
                      key={entry.id}
                      className="bg-slate-50/80 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-xl px-3 py-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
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
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                              <span className="font-bold text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                {entry.ext}
                              </span>
                              <span>Original: {formatBytes(entry.size)}</span>
                              {allocatedBytes && (
                                <span className="font-semibold text-[#F4511E]">
                                  • Batch Budget: ~{formatBytes(allocatedBytes)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeSelected(entry.id)}
                          aria-label={`Remove ${entry.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-500 rounded-md transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {operation === 'compress' &&
                        !bundleZip &&
                        (selectedFiles.length === 1 || targetMode === 'individual') && (
                          <TargetSizeControl
                            compact
                            title="Target Size (Optional)"
                            targetValue={entry.targetValue ?? ''}
                            targetUnit={entry.targetUnit ?? 'MB'}
                            onChangeValue={(val) => updateFileTarget(entry.id, { targetValue: val })}
                            onChangeUnit={(unit) => updateFileTarget(entry.id, { targetUnit: unit })}
                            originalSize={entry.size}
                            disabled={processing}
                          />
                        )}
                    </li>
                  );
                })}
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
                    <span>{typeof progress === 'number' ? `Cancel (${progress}%)` : 'Cancel'}</span>
                  </button>
                )}
              </div>

              {operation === 'compress' && selectedFiles.length > 1 && !bundleZip && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-900 rounded-xl p-2.5 border border-slate-200/80 dark:border-slate-800">
                    <span className="text-[11.5px] font-bold text-slate-700 dark:text-slate-200">
                      Batch Target Mode
                    </span>
                    <div className="inline-flex rounded-lg bg-white dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => setTargetMode('individual')}
                        className={`px-3 py-1 rounded-md text-[11.5px] font-semibold transition-all cursor-pointer ${
                          targetMode === 'individual'
                            ? 'bg-gradient-to-r from-[#FF6D00] to-[#F4511E] text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Individual File Target
                      </button>
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => setTargetMode('batch')}
                        className={`px-3 py-1 rounded-md text-[11.5px] font-semibold transition-all cursor-pointer ${
                          targetMode === 'batch'
                            ? 'bg-gradient-to-r from-[#FF6D00] to-[#F4511E] text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Total Batch Target
                      </button>
                    </div>
                  </div>

                  {targetMode === 'batch' && (
                    <TargetSizeControl
                      title="Total Batch Target Size (Optional)"
                      subtitle="Distributes size budget proportionally across all selected files"
                      targetValue={targetSizeValue}
                      targetUnit={targetSizeUnit}
                      onChangeValue={setTargetSizeValue}
                      onChangeUnit={setTargetSizeUnit}
                      originalSize={selectedFiles.reduce((sum, f) => sum + (f.size || 0), 0)}
                      disabled={processing}
                    />
                  )}
                </div>
              )}

              {(processing || processStatus === 'completed') && (
                <ProcessingProgressCard
                  status={processStatus}
                  isProcessing={processing}
                  isCompleted={processStatus === 'completed'}
                  operationType={operation}
                  progress={progress}
                  stage={progressStage}
                  currentFileName={currentFileName}
                  batchInfo={batchInfo}
                  fileStatuses={fileStatuses}
                  onCancel={processing ? () => { cancelRef.current = true; } : null}
                  summary={(() => {
                    const ok = results.filter((r) => !r.error);
                    if (!ok.length) return null;
                    const totalOriginalSize = ok.reduce((s, r) => s + (r.originalSize || 0), 0);
                    const totalFinalSize = ok.reduce((s, r) => s + (r.finalSize || 0), 0);
                    const spaceSaved = Math.max(0, totalOriginalSize - totalFinalSize);
                    const percentage =
                      totalOriginalSize > 0
                        ? Math.max(0, Math.round((spaceSaved / totalOriginalSize) * 100))
                        : 0;
                    const isBatchMode =
                      operation === 'compress' &&
                      !bundleZip &&
                      selectedFiles.length > 1 &&
                      targetMode === 'batch';
                    const batchTargetBytes = isBatchMode
                      ? computeTargetBytes(targetSizeValue, targetSizeUnit)
                      : null;
                    const targetedItems = ok.filter((r) => r.targetBytes);
                    const requestedTargetBytes = batchTargetBytes
                      ? batchTargetBytes
                      : targetedItems.length > 0
                        ? targetedItems.reduce((s, r) => s + (r.targetBytes || 0), 0)
                        : null;
                    const hasTarget = Boolean(requestedTargetBytes);
                    const targetAchieved = batchTargetBytes
                      ? totalFinalSize <= batchTargetBytes
                      : targetedItems.length > 0
                        ? targetedItems.every((r) => r.targetMet === true)
                        : true;
                    return {
                      totalOriginalSize,
                      totalFinalSize,
                      spaceSaved,
                      percentage,
                      requestedTargetBytes,
                      hasTarget,
                      targetAchieved,
                    };
                  })()}
                />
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
                <div className="flex flex-wrap items-center gap-2">
                  {results.some((r) => !r.error && r.blob) && (
                    <button
                      type="button"
                      onClick={() => {
                        const readyFiles = results
                          .filter((r) => !r.error && r.blob)
                          .map((r) => new File([r.blob], r.processedName || 'file', { type: r.blob.type || 'application/octet-stream' }));
                        setPendingQuickDropFiles(readyFiles);
                        navigate('/quickdrop');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 dark:border-orange-800/60 bg-orange-50 dark:bg-orange-950/30 text-[#F4511E] text-[11.5px] font-semibold px-3 py-1.5 hover:bg-orange-100/80 transition-colors cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send with QuickDrop</span>
                    </button>
                  )}
                  {zipAllUrl && (
                    <button
                      type="button"
                      onClick={() => requestDownload(zipAllUrl.downloadUrl, zipAllUrl.name)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white dark:text-slate-900 text-white text-[11.5px] font-semibold px-3 py-1.5 cursor-pointer"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                      <span>Download All (ZIP)</span>
                    </button>
                  )}
                </div>
              </div>

              <ul className="space-y-2">
                {results.map((res, idx) => (
                  <li
                    key={res.sourceId || `${res.originalName}-${idx}`}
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
                            {res.targetBytes && res.targetMet === true && (
                              <span className="bg-emerald-100 text-emerald-700 font-semibold px-1.5 py-0.5 rounded text-[10px]">
                                Target Met ({formatBytes(res.targetBytes)})
                              </span>
                            )}
                            {res.targetBytes && res.targetMet === false && (
                              <span className="bg-amber-100 text-amber-800 font-semibold px-1.5 py-0.5 rounded text-[10px]">
                                Target Not Achieved ({formatBytes(res.targetBytes)}) • Closest: {formatBytes(res.finalSize)}
                              </span>
                            )}
                            {res.cloudStatus === 'uploading' && (
                              <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 font-semibold px-1.5 py-0.5 rounded text-[10px]">
                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                Uploading to Cloud ({res.cloudProgress ?? 0}%)
                              </span>
                            )}
                            {res.cloudStatus === 'saved' && (
                              <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-700 font-semibold px-1.5 py-0.5 rounded text-[10px]">
                                <Cloud className="w-2.5 h-2.5" />
                                Saved Permanently
                              </span>
                            )}
                            {res.cloudStatus === 'failed' && (
                              <button
                                type="button"
                                onClick={() => uploadResultToCloud(user?.uid, idx, res, operation)}
                                title={res.cloudError}
                                className="inline-flex items-center gap-1 bg-amber-100 hover:bg-amber-200 text-amber-800 font-semibold px-1.5 py-0.5 rounded text-[10px] cursor-pointer"
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                                Cloud Save Failed • Retry
                              </button>
                            )}
                          </div>
                          {res.notice && (
                            <p className="text-[10.5px] text-amber-700 mt-0.5">{res.notice}</p>
                          )}
                          {res.cloudStatus === 'failed' && res.cloudError && (
                            <p className="text-[10.5px] text-amber-700 mt-0.5">{res.cloudError}</p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => requestDownload(res.downloadUrl, res.processedName)}
                          className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-[12px] font-semibold px-3 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#f24e1e]" />
                          <span>Download</span>
                        </button>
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

      <CloudImportModal
        isOpen={showCloudModal}
        onClose={() => setShowCloudModal(false)}
        onImportFiles={(imported) => addFiles(imported)}
        pendingCloudAuth={pendingCloudAuth}
        onClearPendingCloudAuth={() => setPendingCloudAuth(null)}
      />
      <DownloadAuthModal
        isOpen={authModalOpen}
        pendingDownload={pendingDownload}
        onClose={closeAuthModal}
        onAuthenticated={(saveToCloud, authUser) => {
          resumePendingDownload(saveToCloud, authUser);
          const uid = authUser?.uid || authUser?.user?.uid || auth?.currentUser?.uid || user?.uid;
          if (saveToCloud && uid) {
            results.forEach((item, idx) => {
              if (!item.error && item.blob && item.cloudStatus !== 'saved') {
                uploadResultToCloud(uid, idx, item, operation);
              }
            });
          }
        }}
      />
    </section>
  );
}
