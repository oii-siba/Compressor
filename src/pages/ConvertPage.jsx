import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CloudUpload,
  FilePlus2,
  Trash2,
  Download,
  Loader2,
  ArrowRight,
  FileText,
  CheckCircle2,
  AlertCircle,
  FileArchive,
  Square,
  RotateCcw,
  Cloud,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import DownloadAuthModal, { useDownloadGate } from '../components/DownloadAuthModal';
import ProcessingProgressCard from '../components/ProcessingProgressCard';
import QuotaStatusBar from '../components/QuotaStatusBar';
import { useAuth } from '../context/AuthContext';
import { auth } from '../config/firebase';
import { useSettings } from '../context/SettingsContext';
import { saveOperationWithCloudFile } from '../services/firestoreHistory';
import {
  bundleBlobsAsZip,
  formatBytes,
  imagesToPdfClient,
  processImageClient,
  renderPdfFirstPageThumb,
  supportsAvifEncoding,
} from '../services/clientProcessor';
import { convertPdfToImages, getPdfInfo } from '../utils/pdfToImages';

const CONVERSION_GROUPS = [
  {
    group: 'Image Conversion',
    items: [
      { id: 'jpg-png', label: 'JPG to PNG', accept: '.jpg,.jpeg', target: 'png', mode: 'image' },
      { id: 'png-jpg', label: 'PNG to JPG', accept: '.png', target: 'jpg', mode: 'image' },
      { id: 'jpg-webp', label: 'JPG to WebP', accept: '.jpg,.jpeg', target: 'webp', mode: 'image' },
      { id: 'png-webp', label: 'PNG to WebP', accept: '.png', target: 'webp', mode: 'image' },
      { id: 'webp-jpg', label: 'WebP to JPG', accept: '.webp', target: 'jpg', mode: 'image' },
      { id: 'webp-png', label: 'WebP to PNG', accept: '.webp', target: 'png', mode: 'image' },
      { id: 'png-avif', label: 'PNG to AVIF', accept: '.png', target: 'avif', mode: 'image' },
      { id: 'jpg-avif', label: 'JPG to AVIF', accept: '.jpg,.jpeg', target: 'avif', mode: 'image' },
    ],
  },
  {
    group: 'PDF Conversion',
    items: [
      { id: 'img-pdf', label: 'Images to PDF', accept: '.jpg,.jpeg,.png,.webp', target: 'pdf', mode: 'img-pdf' },
      { id: 'pdf-jpg', label: 'PDF pages to JPG', accept: '.pdf', target: 'jpg', mode: 'pdf-img' },
      { id: 'pdf-png', label: 'PDF pages to PNG', accept: '.pdf', target: 'png', mode: 'pdf-img' },
    ],
  },
  {
    group: 'Document Conversion',
    items: [
      { id: 'docx-pdf', label: 'DOCX to PDF', accept: '.docx', target: 'pdf', mode: 'docx-pdf' },
      { id: 'pdf-docx', label: 'PDF to DOCX', accept: '.pdf', target: 'docx', mode: 'pdf-docx' },
    ],
  },
];

const ALL_CONVERSIONS = CONVERSION_GROUPS.flatMap((g) => g.items);

function parsePageSelection(input, maxPages) {
  if (!input || !input.trim()) return null;
  const set = new Set();
  for (const part of input.split(',')) {
    const trimmed = part.trim();
    if (trimmed.includes('-')) {
      const [s, e] = trimmed.split('-').map((n) => parseInt(n, 10));
      if (Number.isFinite(s) && Number.isFinite(e)) {
        for (let p = Math.max(1, s); p <= Math.min(maxPages, e); p++) set.add(p);
      }
    } else {
      const n = parseInt(trimmed, 10);
      if (Number.isFinite(n) && n >= 1 && n <= maxPages) set.add(n);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export default function ConvertPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { settings } = useSettings();
  const maxBatchFiles = 50;
  const maxFileSizeMb = 100;
  const fileInputRef = useRef(null);
  const previewUrlsRef = useRef([]);
  const resultUrlsRef = useRef([]);
  const cancelRef = useRef(false);

  const initialTo = searchParams.get('to');
  const [activeConv, setActiveConv] = useState(
    ALL_CONVERSIONS.find((c) => c.target === initialTo) || ALL_CONVERSIONS[2]
  );

  const [files, setFiles] = useState([]);
  const [quality, setQuality] = useState(settings.quality || 80);
  const [avifSupported, setAvifSupported] = useState(true);

  // Images to PDF options
  const [paperSize, setPaperSize] = useState('a4');
  const [orientation, setOrientation] = useState('portrait');
  const [margin, setMargin] = useState('small');

  // PDF to Images page selection
  const [pdfPageCount, setPdfPageCount] = useState(null);
  const [pageRangeInput, setPageRangeInput] = useState('');

  const [isDragging, setIsDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processStatus, setProcessStatus] = useState('idle');
  const [progress, setProgress] = useState(null);
  const [progressStage, setProgressStage] = useState('Preparing File');
  const [currentFileName, setCurrentFileName] = useState('');
  const [batchInfo, setBatchInfo] = useState(null);
  const [fileStatuses, setFileStatuses] = useState([]);
  const [results, setResults] = useState([]);
  const [zipAllUrl, setZipAllUrl] = useState(null);
  const [error, setError] = useState('');
  const {
    pendingDownload,
    authModalOpen,
    requestDownload,
    resumePendingDownload,
    closeAuthModal,
  } = useDownloadGate(user, setError);

  useEffect(() => {
    supportsAvifEncoding().then(setAvifSupported);
    return () => {
      previewUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      resultUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const addFiles = async (fileList) => {
    const rawIncoming = Array.from(fileList || []);
    if (!rawIncoming.length) return;
    const availableSlots = maxBatchFiles - files.length;
    if (availableSlots <= 0) {
      setError(`Maximum of ${maxBatchFiles} files allowed per batch.`);
      return;
    }
    const incoming = rawIncoming.slice(0, availableSlots);
    setError('');
    setResults([]);
    setZipAllUrl(null);

    const maxBytes = maxFileSizeMb * 1024 * 1024;
    const mapped = [];
    for (const file of incoming) {
      if (file.size === 0) {
        setError(`${file.name} is empty (0 bytes) and was skipped.`);
        continue;
      }
      if (file.size > maxBytes) {
        setError(`${file.name} exceeds the ${maxFileSizeMb} MB per-file limit.`);
        continue;
      }
      const ext = file.name.includes('.') ? file.name.split('.').pop().toUpperCase() : 'FILE';
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
      if (previewUrl) previewUrlsRef.current.push(previewUrl);
      mapped.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        name: file.name,
        ext,
        size: file.size,
        previewUrl,
      });
    }

    if (rawIncoming.length > availableSlots) {
      setError(`Only ${maxBatchFiles} files are allowed per batch.`);
    }

    if (!mapped.length) return;
    setFiles((prev) => [...prev, ...mapped]);

    for (const entry of mapped) {
      if (entry.ext === 'PDF') {
        getPdfInfo(entry.file)
          .then(({ pageCount }) => setPdfPageCount(pageCount))
          .catch(() => {});
        renderPdfFirstPageThumb(entry.file)
          .then(({ thumbUrl }) => {
            setFiles((prev) =>
              prev.map((item) =>
                item.id === entry.id ? { ...item, previewUrl: thumbUrl } : item
              )
            );
          })
          .catch(() => {});
      }
    }
  };

  const removeFile = (id) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((f) => f.id !== id);
      if (next.length === 0) setPdfPageCount(null);
      return next;
    });
  };

  const uploadConvertedToCloud = async (targetUid, idx, item) => {
    if (!targetUid || !item?.blob) return;
    setResults((prev) =>
      prev.map((r, i) =>
        i === idx ? { ...r, cloudStatus: 'uploading', cloudProgress: 0, cloudError: '' } : r
      )
    );
    const cloudRes = await saveOperationWithCloudFile(
      targetUid,
      { ...item, operationType: 'conversion' },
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

  const handleConvert = async () => {
    if (!files.length || processing) return;
    if (activeConv.mode === 'unsupported-doc') {
      setError(
        `${activeConv.label} requires a dedicated document engine (LibreOffice) and is not available in client-side mode.`
      );
      return;
    }

    cancelRef.current = false;
    const runOperationId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    resultUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    resultUrlsRef.current = [];

    setProcessing(true);
    setProcessStatus('preparing');
    setProgress(files.length > 1 ? 0 : null);
    setProgressStage('Preparing File');
    setCurrentFileName(files[0]?.name || '');
    setBatchInfo({ current: 1, total: files.length });
    setFileStatuses(files.map((f) => ({ name: f.name, status: 'pending' })));
    setError('');
    setResults([]);
    setZipAllUrl(null);

    try {
      const processed = [];

      if (activeConv.mode === 'pdf-img') {
        for (let i = 0; i < files.length; i++) {
          if (cancelRef.current) break;
          const entry = files[i];
          setCurrentFileName(entry.name);
          setBatchInfo({ current: i + 1, total: files.length });
          setProgressStage('Reading File');
          setFileStatuses((prev) =>
            prev.map((item, idx) => (idx === i ? { ...item, status: 'processing' } : item))
          );
          if (!entry.name.toLowerCase().endsWith('.pdf')) {
            processed.push({
              originalName: entry.name,
              error: `Expected a PDF file for ${activeConv.label}.`,
            });
            setFileStatuses((prev) =>
              prev.map((item, idx) => (idx === i ? { ...item, status: 'error' } : item))
            );
            continue;
          }
          setProgressStage('Processing');
          const selectedPages = pdfPageCount
            ? parsePageSelection(pageRangeInput, pdfPageCount)
            : null;
          const res = await convertPdfToImages(
            entry.file,
            activeConv.target,
            (p) => setProgress(p),
            selectedPages
          );
          resultUrlsRef.current.push(res.downloadUrl);
          if (res.pages) {
            res.pages.forEach((p) => resultUrlsRef.current.push(p.downloadUrl));
          }
          processed.push(res);
          setFileStatuses((prev) =>
            prev.map((item, idx) => (idx === i ? { ...item, status: 'done' } : item))
          );
        }
      } else if (activeConv.mode === 'img-pdf') {
        setProgressStage('Processing');
        setCurrentFileName(files.length > 1 ? `${files.length} images → PDF` : files[0]?.name);
        const res = await imagesToPdfClient(
          files.map((f) => f.file),
          { paperSize, orientation, margin }
        );
        resultUrlsRef.current.push(res.downloadUrl);
        processed.push(res);
        setFileStatuses(files.map((f) => ({ name: f.name, status: 'done' })));
        setProgress(100);
      } else if (activeConv.mode === 'pdf-docx') {
        const idToken = auth?.currentUser ? await auth.currentUser.getIdToken().catch(() => null) : null;
        for (let i = 0; i < files.length; i++) {
          if (cancelRef.current) break;
          const entry = files[i];
          setCurrentFileName(entry.name);
          setBatchInfo({ current: i + 1, total: files.length });
          setProgressStage('Reading File');
          setFileStatuses((prev) =>
            prev.map((item, idx) => (idx === i ? { ...item, status: 'processing' } : item))
          );
          if (!entry.name.toLowerCase().endsWith('.pdf')) {
            processed.push({
              originalName: entry.name,
              error: 'Only .pdf files are supported for PDF to DOCX conversion.',
            });
            setFileStatuses((prev) =>
              prev.map((item, idx) => (idx === i ? { ...item, status: 'error' } : item))
            );
            continue;
          }
          try {
            setProgressStage('Processing');
            const controller = new AbortController();
            const abortInterval = setInterval(() => {
              if (cancelRef.current) controller.abort();
            }, 150);

            const formData = new FormData();
            formData.append('file', entry.file);
            const res = await fetch('/api/convert/pdf-to-docx', {
              method: 'POST',
              headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
              body: formData,
              signal: controller.signal,
            }).finally(() => clearInterval(abortInterval));

            if (!res.ok) {
              const errJson = await res.json().catch(() => ({}));
              throw new Error(errJson.error || `PDF to DOCX conversion failed (${res.status}).`);
            }
            const docxBlob = await res.blob();
            const outName = entry.name.replace(/\.pdf$/i, '.docx');
            const downloadUrl = URL.createObjectURL(docxBlob);
            resultUrlsRef.current.push(downloadUrl);

            processed.push({
              originalName: entry.name,
              processedName: outName,
              originalSize: entry.size,
              finalSize: docxBlob.size,
              outputFormat: 'DOCX',
              blob: docxBlob,
              downloadUrl,
              beforeUrl: entry.previewUrl || null,
            });
          } catch (err) {
            if (err.name === 'AbortError' || cancelRef.current) {
              break;
            }
            processed.push({
              originalName: entry.name,
              error: err.message || 'PDF to DOCX conversion failed.',
            });
          }
          setProgress(Math.round(((i + 1) / files.length) * 100));
        }
      } else if (activeConv.mode === 'docx-pdf') {
        const idToken = auth?.currentUser ? await auth.currentUser.getIdToken().catch(() => null) : null;
        for (let i = 0; i < files.length; i++) {
          if (cancelRef.current) break;
          const entry = files[i];
          if (!entry.name.toLowerCase().endsWith('.docx')) {
            processed.push({
              originalName: entry.name,
              error: 'Only .docx Word documents are supported for DOCX to PDF conversion.',
            });
            continue;
          }
          try {
            setProgressStage('Processing');
            const formData = new FormData();
            formData.append('file', entry.file);
            const res = await fetch('/api/convert/docx-to-pdf', {
              method: 'POST',
              headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
              body: formData,
            });
            if (!res.ok) {
              const errJson = await res.json().catch(() => ({}));
              throw new Error(errJson.error || `DOCX to PDF conversion failed (${res.status}).`);
            }
            const pdfBlob = await res.blob();
            const outName = entry.name.replace(/\.docx$/i, '.pdf');
            const downloadUrl = URL.createObjectURL(pdfBlob);
            resultUrlsRef.current.push(downloadUrl);

            let afterUrl = null;
            try {
              const thumb = await renderPdfFirstPageThumb(
                new File([pdfBlob], outName, { type: 'application/pdf' })
              );
              afterUrl = thumb.thumbUrl;
              if (afterUrl) resultUrlsRef.current.push(afterUrl);
            } catch {
              // Preview thumbnail optional
            }

            processed.push({
              originalName: entry.name,
              processedName: outName,
              originalSize: entry.size,
              finalSize: pdfBlob.size,
              outputFormat: 'PDF',
              blob: pdfBlob,
              downloadUrl,
              afterUrl,
            });
          } catch (err) {
            processed.push({
              originalName: entry.name,
              error: err.message || 'DOCX to PDF conversion failed.',
            });
          }
          setProgress(Math.round(((i + 1) / files.length) * 100));
        }
      } else {
        for (let i = 0; i < files.length; i++) {
          if (cancelRef.current) break;
          const entry = files[i];
          setCurrentFileName(entry.name);
          setBatchInfo({ current: i + 1, total: files.length });
          setProgressStage('Processing');
          setFileStatuses((prev) =>
            prev.map((item, idx) => (idx === i ? { ...item, status: 'processing' } : item))
          );
          try {
            const res = await processImageClient(entry.file, {
              quality,
              compressionLevel: 'balanced',
              targetFormat: activeConv.target,
              preserveMetadata: settings.preserveMetadata,
              isConversion: true,
            });
            res.beforeUrl = entry.previewUrl;
            resultUrlsRef.current.push(res.downloadUrl);
            processed.push(res);
            setFileStatuses((prev) =>
              prev.map((item, idx) => (idx === i ? { ...item, status: 'done' } : item))
            );
          } catch (err) {
            processed.push({
              originalName: entry.name,
              error: err.message || 'Conversion failed.',
            });
            setFileStatuses((prev) =>
              prev.map((item, idx) => (idx === i ? { ...item, status: 'error' } : item))
            );
          }
          if (files.length > 1) {
            setProgress(Math.round(((i + 1) / files.length) * 100));
          }
        }
      }

      if (cancelRef.current) {
        setError('Conversion cancelled.');
        setProcessing(false);
        setProcessStatus('cancelled');
        setResults(processed);
        return;
      }

      setProcessStatus('finalizing');
      setProgressStage('Finalizing');
      setResults(processed);

      const successful = processed.filter((r) => !r.error && r.blob);
      if (successful.length > 1) {
        const bundled = await bundleBlobsAsZip(successful, 'converted-images.zip');
        resultUrlsRef.current.push(bundled.downloadUrl);
        setZipAllUrl(bundled);
      }

      // Immediately transition UI out of active processing as soon as output Blobs are ready
      setProcessing(false);
      if (successful.length > 0) {
        setProgressStage('Completed');
        setProgress(100);
        setProcessStatus('completed');
      } else {
        setProcessStatus('error');
      }

      const activeUid = user?.uid || auth?.currentUser?.uid;
      if (activeUid && successful.length > 0) {
        await Promise.all(
          processed.map((item, idx) =>
            !item.error && item.blob
              ? uploadConvertedToCloud(activeUid, idx, item)
              : Promise.resolve()
          )
        );
      }
    } catch (err) {
      setError(err.message || 'Conversion failed.');
      setProcessStatus('error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <PageShell>
      <div className="max-w-[960px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="text-center mb-7">
          <h1 className="font-serif font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
            File Format Converter
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Convert images, merge images to PDF, or export PDF pages locally in your browser.
          </p>
        </div>

        {/* Conversion Type Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          {CONVERSION_GROUPS.map((grp) => (
            <div
              key={grp.group}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                {grp.group}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {grp.items.map((item) => {
                  const active = activeConv.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveConv(item);
                        setError('');
                        setResults([]);
                        setZipAllUrl(null);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all inline-flex items-center gap-1 ${
                        active
                          ? 'bg-[#f24e1e] border-[#f24e1e] text-white shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {activeConv.target === 'avif' && !avifSupported && (
          <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              AVIF encoding is not supported by this browser version. Please use WebP or PNG instead.
            </span>
          </div>
        )}

        {activeConv.mode === 'pdf-docx' && (
          <div className="mb-5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 px-4 py-3 text-xs text-blue-900 dark:text-blue-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-blue-600" />
            <span>
              Converts text, headings, tables, embedded images, and scanned pages (via OCR) into an
              editable <strong>.docx</strong> file. Highly complex multi-column layouts may vary
              slightly.
            </span>
          </div>
        )}

        {activeConv.mode === 'unsupported-doc' && (
          <div className="mb-5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{activeConv.label}</strong> requires a dedicated document engine (LibreOffice)
              and cannot be reliably converted purely inside the browser.
            </span>
          </div>
        )}

        {/* Converter Upload Box */}
        <div className="bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 rounded-[18px] p-3.5">
          <QuotaStatusBar
            uploadedCount={files.length}
            succeededCount={results.length ? results.filter((r) => !r.error).length : null}
            failedCount={results.length ? results.filter((r) => r.error).length : null}
          />
          <div className="bg-white dark:bg-slate-950 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-3">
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
              className={`rounded-lg border-[1.5px] border-dashed py-8 px-4 text-center transition-colors ${
                isDragging
                  ? 'border-[#f24e1e] bg-orange-50/40'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <CloudUpload className="w-10 h-10 text-slate-300 mx-auto mb-2.5" strokeWidth={1.6} />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Selected Conversion: <span className="text-[#f24e1e]">{activeConv.label}</span>
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Drag and drop files here, or click Select Files (100% local in browser)
              </p>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#f8572a] to-[#ea4315] text-white text-xs font-semibold px-4 py-2.5 shadow-sm"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Select Files</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={activeConv.accept}
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Conversion Options */}
            {activeConv.mode === 'image' && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900 rounded-xl p-3 border border-slate-200/70 dark:border-slate-800 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Output Quality: <strong className="text-[#f24e1e]">{quality}%</strong>
                </span>
                <input
                  type="range"
                  min="20"
                  max="95"
                  step="5"
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-48 accent-[#f24e1e]"
                />
              </div>
            )}

            {activeConv.mode === 'img-pdf' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 dark:bg-slate-900 rounded-xl p-3 border border-slate-200/70 dark:border-slate-800 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Paper Size
                  </label>
                  <select
                    value={paperSize}
                    onChange={(e) => setPaperSize(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="a4">A4</option>
                    <option value="letter">Letter</option>
                    <option value="fit">Fit Image</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Orientation
                  </label>
                  <select
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Margins
                  </label>
                  <select
                    value={margin}
                    onChange={(e) => setMargin(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="none">None</option>
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                  </select>
                </div>
              </div>
            )}

            {activeConv.mode === 'pdf-img' && pdfPageCount && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900 rounded-xl p-3 border border-slate-200/70 dark:border-slate-800 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Detected {pdfPageCount} page(s). Select pages (optional):
                </span>
                <input
                  type="text"
                  value={pageRangeInput}
                  onChange={(e) => setPageRangeInput(e.target.value)}
                  placeholder={`All (e.g. 1-${Math.min(3, pdfPageCount)})`}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs w-48"
                />
              </div>
            )}

            {files.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <ul className="space-y-2 max-h-[190px] overflow-y-auto">
                  {files.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-lg px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {f.previewUrl ? (
                          <img
                            src={f.previewUrl}
                            alt={f.name}
                            className="w-9 h-9 rounded object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4 text-slate-500" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {f.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {f.ext} • {formatBytes(f.size)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFile(f.id)}
                        aria-label={`Remove ${f.name}`}
                        className="p-1 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>

                <div className="flex justify-end gap-2">
                  {!processing ? (
                    <button
                      type="button"
                      onClick={handleConvert}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#f8572a] to-[#ea4315] text-white text-xs font-semibold px-4 py-2 shadow-sm"
                    >
                      <span>Convert to {activeConv.target.toUpperCase()}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        cancelRef.current = true;
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold px-4 py-2"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>{typeof progress === 'number' ? `Cancel (${progress}%)` : 'Cancel'}</span>
                    </button>
                  )}
                </div>

                {(processing || processStatus === 'completed') && (
                  <ProcessingProgressCard
                    status={processStatus}
                    isProcessing={processing}
                    isCompleted={processStatus === 'completed'}
                    operationType="convert"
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
                      return { totalOriginalSize, totalFinalSize, spaceSaved, percentage };
                    })()}
                  />
                )}
              </div>
            )}

            {error && (
              <div className="mt-2 flex items-center justify-center gap-2 text-xs font-medium text-red-500">
                <span>{error}</span>
                {files.length > 0 && !processing && activeConv.mode !== 'unsupported-doc' && (
                  <button
                    type="button"
                    onClick={handleConvert}
                    className="inline-flex items-center gap-1 text-slate-700 underline"
                  >
                    <RotateCcw className="w-3 h-3" /> Retry
                  </button>
                )}
              </div>
            )}

            {results.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Conversion complete (processed locally)</span>
                  </div>
                  {zipAllUrl && (
                    <button
                      type="button"
                      onClick={() => requestDownload(zipAllUrl.downloadUrl, zipAllUrl.name)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold px-3 py-1.5 cursor-pointer"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                      <span>Download All (ZIP)</span>
                    </button>
                  )}
                </div>

                {results.map((res, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg p-3 border ${
                      res.error
                        ? 'bg-red-50/50 border-red-200 text-xs text-red-600'
                        : 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-900 space-y-2'
                    }`}
                  >
                    {res.error ? (
                      <span>
                        {res.originalName}: {res.error}
                      </span>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            {res.mimeType?.startsWith('image/') && res.downloadUrl && (
                              <img
                                src={res.downloadUrl}
                                alt={res.processedName}
                                className="w-10 h-10 rounded object-cover border border-emerald-200"
                              />
                            )}
                            <div>
                              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                {res.processedName}
                              </p>
                              <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                                <span>
                                  {formatBytes(res.originalSize)} → {formatBytes(res.finalSize)} •{' '}
                                  <span className="font-bold">{res.outputFormat}</span>
                                  {res.pageCount ? ` (${res.pageCount} pages)` : ''}
                                </span>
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
                                    onClick={() => uploadConvertedToCloud(user?.uid, idx, res)}
                                    title={res.cloudError}
                                    className="inline-flex items-center gap-1 bg-amber-100 hover:bg-amber-200 text-amber-800 font-semibold px-1.5 py-0.5 rounded text-[10px] cursor-pointer"
                                  >
                                    <RotateCcw className="w-2.5 h-2.5" />
                                    Cloud Save Failed • Retry
                                  </button>
                                )}
                              </p>
                              {res.cloudStatus === 'failed' && res.cloudError && (
                                <p className="text-[10.5px] text-amber-700 mt-0.5">{res.cloudError}</p>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => requestDownload(res.downloadUrl, res.processedName)}
                            className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[#f24e1e]" />
                            <span>Download</span>
                          </button>
                        </div>

                        {/* Individual PDF Page Downloads */}
                        {res.pages && res.pages.length > 1 && (
                          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-emerald-200/60">
                            {res.pages.map((pg) => (
                              <button
                                key={pg.pageNumber}
                                type="button"
                                onClick={() => requestDownload(pg.downloadUrl, pg.name)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold bg-white border border-slate-200 px-2.5 py-1 rounded-md text-slate-700 hover:text-[#f24e1e] cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Page {pg.pageNumber}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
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
                uploadConvertedToCloud(uid, idx, item);
              }
            });
          }
        }}
      />
    </PageShell>
  );
}
