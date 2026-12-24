import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileArchive,
  FileText,
  Image as ImageIcon,
  Laptop,
  Link2,
  Loader2,
  Music,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  UploadCloud,
  Video,
  X,
  AlertCircle,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import LandingFooterSection from '../components/LandingFooterSection';
import QuickDropQrScannerModal from '../components/QuickDropQrScannerModal';
import { formatBytes } from '../utils/compressFile';
import {
  buildQuickDropShareUrl,
  cancelQuickDropSession,
  consumePendingQuickDropFiles,
  createQuickDropSession,
  getQuickDropCapabilities,
  getQuickDropFileUrl,
  getQuickDropStatus,
  getQuickDropZipUrl,
  parseQuickDropInput,
  resolveQuickDropSession,
} from '../services/quickdrop';

const STATUS_LABELS = {
  idle: 'Select Files',
  uploading: 'Uploading',
  preparing: 'Preparing Transfer',
  waiting: 'Waiting for Receiver',
  connected: 'Receiver Connected',
  downloading: 'Downloading',
  completed: 'Completed',
  expired: 'Expired',
  cancelled: 'Cancelled',
  failed: 'Failed',
};

const QUICKDROP_FAQS = [
  {
    q: 'How long are QuickDrop files stored?',
    a: 'Every QuickDrop session expires automatically after 5 minutes. Temporary files are deleted from the server upon expiry, cancellation, or one-time download completion.',
  },
  {
    q: 'Can I send files from my laptop to my phone without cables?',
    a: 'Yes. Upload files on your laptop to generate a QR code and 6-digit pairing code, then scan the QR code or enter the code on your phone.',
  },
  {
    q: 'What if camera QR scanning is blocked or unsupported?',
    a: 'You can always type the 6-digit pairing code or paste the QuickDrop transfer link directly into the Receive Files panel.',
  },
  {
    q: 'Can I send files I just compressed in Compressor?',
    a: 'Yes. After compressing or converting files, click "Send with QuickDrop" to prefill your processed files without re-compressing them.',
  },
];

function getFileIcon(name = '', mime = '') {
  const lower = name.toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|svg)$/.test(lower)) {
    return ImageIcon;
  }
  if (mime.startsWith('video/') || /\.(mp4|mov|webm|avi)$/.test(lower)) {
    return Video;
  }
  if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/.test(lower)) {
    return Music;
  }
  if (/\.(zip|gz|tar|rar|7z)$/.test(lower)) {
    return FileArchive;
  }
  return FileText;
}

function getExtBadge(name = '') {
  const parts = String(name).split('.');
  return parts.length > 1 ? parts.pop().toUpperCase().slice(0, 5) : 'FILE';
}

function formatCodeDisplay(code = '') {
  const clean = String(code).replace(/\D/g, '');
  if (clean.length === 6) {
    return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  }
  return clean;
}

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function QuickDropPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sendSectionRef = useRef(null);
  const receiveSectionRef = useRef(null);
  const fileInputRef = useRef(null);
  const uploadAbortRef = useRef(null);

  // Server capabilities
  const [capabilities, setCapabilities] = useState(null);

  // Sender state
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [oneTime, setOneTime] = useState(false);
  const [sendStatus, setSendStatus] = useState('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [sendError, setSendError] = useState('');
  const [senderSession, setSenderSession] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [remainingMs, setRemainingMs] = useState(0);
  const [copiedType, setCopiedType] = useState('');

  // Receiver state
  const [receiveInput, setReceiveInput] = useState('');
  const [receiveLoading, setReceiveLoading] = useState(false);
  const [receiveError, setReceiveError] = useState('');
  const [receiverSession, setReceiverSession] = useState(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);

  const totalSelectedSize = useMemo(
    () => selectedFiles.reduce((sum, f) => sum + (f.size || 0), 0),
    [selectedFiles]
  );

  // Load any prefilled files handed off from Compressor/Converter
  useEffect(() => {
    const incoming = consumePendingQuickDropFiles();
    if (incoming.length > 0) {
      setSelectedFiles(incoming);
      setTimeout(() => {
        sendSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  }, []);

  // Fetch QuickDrop server capabilities
  useEffect(() => {
    getQuickDropCapabilities()
      .then((data) => setCapabilities(data))
      .catch(() => setCapabilities(null));
  }, []);

  // Auto-resolve ?session=...&token=... from QR scan / shared URL
  const handleConnect = useCallback(async (overrideInput) => {
    const raw = typeof overrideInput === 'string' ? overrideInput : receiveInput;
    const parsed = parseQuickDropInput(raw);
    if (!parsed) {
      setReceiveError('Enter a valid 6-digit QuickDrop code or paste a QuickDrop transfer link.');
      return;
    }

    setReceiveError('');
    setReceiveLoading(true);
    try {
      const resolved = await resolveQuickDropSession(parsed);
      setReceiverSession(resolved);
    } catch (err) {
      setReceiverSession(null);
      setReceiveError(err?.message || 'Unable to connect to transfer session.');
    } finally {
      setReceiveLoading(false);
    }
  }, [receiveInput]);

  useEffect(() => {
    const sid = searchParams.get('session');
    const token = searchParams.get('token');
    if (sid && token) {
      setReceiveLoading(true);
      setReceiveError('');
      resolveQuickDropSession({ sessionId: sid, token })
        .then((resolved) => {
          setReceiverSession(resolved);
          setTimeout(() => {
            receiveSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 120);
        })
        .catch((err) => {
          setReceiveError(err?.message || 'This QuickDrop link is invalid or expired.');
        })
        .finally(() => {
          setReceiveLoading(false);
          setSearchParams({}, { replace: true });
        });
    }
  }, [searchParams, setSearchParams]);

  // Generate QR code image whenever senderSession updates
  const shareUrl = useMemo(() => {
    if (!senderSession?.sessionId || !senderSession?.downloadToken) return '';
    return buildQuickDropShareUrl(senderSession.sessionId, senderSession.downloadToken);
  }, [senderSession?.sessionId, senderSession?.downloadToken]);

  useEffect(() => {
    if (!shareUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [shareUrl]);

  // Countdown + live backend status polling for sender session
  useEffect(() => {
    if (!senderSession?.sessionId || !senderSession?.senderToken) return undefined;

    const tick = () => {
      const left = Math.max(0, senderSession.expiresAt - Date.now());
      setRemainingMs(left);
      if (left <= 0 && sendStatus !== 'completed' && sendStatus !== 'cancelled') {
        setSendStatus('expired');
      }
    };
    tick();
    const timerId = setInterval(tick, 1000);

    const pollId = setInterval(async () => {
      try {
        const st = await getQuickDropStatus(senderSession.sessionId, senderSession.senderToken);
        setSendStatus(st.status);
        setSenderSession((prev) => (prev ? { ...prev, files: st.files, status: st.status } : prev));
        if (['expired', 'cancelled', 'completed'].includes(st.status)) {
          clearInterval(pollId);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2500);

    return () => {
      clearInterval(timerId);
      clearInterval(pollId);
    };
  }, [senderSession?.sessionId, senderSession?.senderToken, senderSession?.expiresAt, sendStatus]);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    setSendError('');
    setSelectedFiles((prev) => {
      const existingKeys = new Set(prev.map((f) => `${f.name}:${f.size}`));
      const next = [...prev];
      for (const f of incoming) {
        const key = `${f.name}:${f.size}`;
        if (!existingKeys.has(key) && next.length < 10) {
          existingKeys.add(key);
          next.push(f);
        }
      }
      return next;
    });
  };

  const handleRemoveFile = (index) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSendFiles = async () => {
    if (selectedFiles.length === 0 || sendStatus === 'uploading') return;
    setSendError('');
    setUploadProgress(0);
    setSendStatus('uploading');

    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      const created = await createQuickDropSession({
        files: selectedFiles,
        oneTime,
        signal: controller.signal,
        onProgress: (pct) => {
          setUploadProgress(pct);
          if (pct >= 100) setSendStatus('preparing');
        },
      });
      setSenderSession(created);
      setRemainingMs(Math.max(0, created.expiresAt - Date.now()));
      setSendStatus(created.status || 'waiting');
    } catch (err) {
      if (err?.name === 'AbortError') {
        setSendStatus('cancelled');
        setSendError('Upload was cancelled.');
      } else {
        setSendStatus('failed');
        setSendError(err?.message || 'Failed to create QuickDrop transfer.');
      }
    } finally {
      uploadAbortRef.current = null;
    }
  };

  const handleCancelUploadOrSession = async () => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      return;
    }
    if (senderSession?.sessionId && senderSession?.senderToken) {
      try {
        await cancelQuickDropSession(senderSession.sessionId, senderSession.senderToken);
      } catch {
        // Ignore cancel errors
      }
      setSendStatus('cancelled');
    }
  };

  const handleResetSender = () => {
    setSenderSession(null);
    setSelectedFiles([]);
    setUploadProgress(0);
    setSendStatus('idle');
    setSendError('');
    setQrDataUrl('');
  };

  const handleCopy = async (text, type) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(''), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleNativeShare = async () => {
    if (!shareUrl || !navigator.share) return;
    try {
      await navigator.share({
        title: 'QuickDrop File Transfer',
        text: `Use QuickDrop code ${formatCodeDisplay(senderSession?.code)} to receive files:`,
        url: shareUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  return (
    <PageShell showFloatingIcons>
      <div className="saas-section-reveal max-w-[1060px] w-full mx-auto px-4 sm:px-6 pt-7 sm:pt-10 pb-10 space-y-14">
        {/* 1. Hero Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 text-center lg:text-left space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-orange-50/90 dark:bg-orange-950/40 border border-orange-200/70 dark:border-orange-800/60 px-3.5 py-1 text-[11.5px] font-semibold text-[#d93d0e] dark:text-orange-300 shadow-[0_2px_10px_rgba(244,81,30,0.08)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F24E1E] animate-pulse motion-reduce:animate-none" />
              <span>QuickDrop • Fast • Secure • No cable needed</span>
            </div>

            <h1 className="font-serif font-bold text-[#1e1a17] dark:text-white text-[32px] sm:text-[44px] lg:text-[48px] leading-[1.12] tracking-[-0.025em]">
              Send files.{' '}
              <span className="saas-heading-accent italic">Switch devices.</span> Done.
            </h1>

            <p className="text-[14px] sm:text-[15.5px] text-slate-500 dark:text-slate-400 leading-[1.65] max-w-[540px] mx-auto lg:mx-0">
              Transfer files instantly between your phone, laptop, and desktop using a QR code or a
              simple 6-digit code.
            </p>

            <div className="pt-1 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <button
                type="button"
                onClick={() => sendSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#ff6a2b] via-[#f4511e] to-[#ea3c12] hover:brightness-105 text-white text-sm font-semibold px-6 py-3 shadow-[0_8px_22px_rgba(244,81,30,0.34)] transition-all hover:-translate-y-0.5 active:scale-[0.98]"
              >
                <Send className="w-4 h-4" />
                <span>Send Files</span>
              </button>

              <button
                type="button"
                onClick={() => receiveSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#F4511E]/50 text-slate-800 dark:text-slate-100 text-sm font-semibold px-6 py-3 shadow-xs transition-all hover:-translate-y-0.5 active:scale-[0.98]"
              >
                <QrCode className="w-4 h-4 text-[#F4511E]" />
                <span>Receive Files</span>
              </button>
            </div>
          </div>

          {/* Laptop -> Mobile Visual Illustration */}
          <div className="lg:col-span-5">
            <div className="relative rounded-3xl bg-gradient-to-br from-orange-50/90 via-white to-purple-50/80 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800/80 border border-orange-100/90 dark:border-slate-800 p-6 shadow-[0_18px_46px_rgba(244,81,30,0.1)]">
              <div className="flex items-center justify-between gap-3">
                {/* Laptop Card */}
                <div className="flex-1 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-sm text-center">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-[#F4511E] flex items-center justify-center mx-auto mb-2">
                    <Laptop className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">Laptop</p>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Select &amp; Drop
                  </p>
                </div>

                {/* Animated Transfer Bridge */}
                <div className="flex flex-col items-center gap-1 px-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#FF6D00] to-[#9333ea] text-white text-[10px] font-bold tracking-wider uppercase shadow-xs">
                    482 731
                  </span>
                  <div className="flex items-center gap-1 text-[#F4511E]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF6D00] animate-ping motion-reduce:animate-none" />
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>

                {/* Mobile Card */}
                <div className="flex-1 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-sm text-center">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto mb-2">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">Phone</p>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Scan &amp; Save
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Storage Notice for Vercel Serverless */}
        {capabilities && !capabilities.persistentStorage && (
          <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#F4511E] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Serverless Storage Notice:</strong> {capabilities.note}
            </p>
          </div>
        )}

        {/* 2. Two-Column Send & Receive Workspace */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* SEND FILES CARD */}
          <div
            ref={sendSectionRef}
            className="saas-card bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-[0_14px_40px_rgba(15,23,42,0.06)] p-5 sm:p-7 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif font-bold text-2xl text-slate-900 dark:text-white">
                  Send Files
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Up to 10 files • Max {capabilities?.maxFileSizeBytes ? formatBytes(capabilities.maxFileSizeBytes) : '25 MB'} per file
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60 px-3 py-1 text-[11px] font-semibold text-[#F4511E]">
                {STATUS_LABELS[sendStatus] || 'Ready'}
              </span>
            </div>

            {!senderSession ? (
              <>
                {/* Dropzone */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    addFiles(e.dataTransfer?.files);
                  }}
                  className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center cursor-pointer transition-all ${
                    isDragging
                      ? 'border-[#F4511E] bg-orange-50/70 dark:bg-orange-950/25'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-[#F4511E]/60'
                  }`}
                >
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
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FF6D00] to-[#F4511E] text-white flex items-center justify-center mx-auto mb-3 shadow-[0_8px_20px_rgba(244,81,30,0.28)]">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Drag &amp; drop files here, or tap to select
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Images, PDFs, videos, archives, and documents supported
                  </p>
                </div>

                {/* Selected File List */}
                {selectedFiles.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {selectedFiles.length} {selectedFiles.length === 1 ? 'file' : 'files'} selected
                      </span>
                      <span>Total: {formatBytes(totalSelectedSize)}</span>
                    </div>

                    <ul className="max-h-56 overflow-y-auto space-y-2 pr-1">
                      {selectedFiles.map((file, idx) => {
                        const Icon = getFileIcon(file.name, file.type);
                        return (
                          <li
                            key={`${file.name}-${file.size}-${idx}`}
                            className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2.5"
                          >
                            <Icon className="w-4 h-4 text-[#F4511E] shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {file.name}
                              </p>
                              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                {getExtBadge(file.name)} • {formatBytes(file.size)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveFile(idx)}
                              disabled={sendStatus === 'uploading'}
                              aria-label={`Remove ${file.name}`}
                              className="p-1 text-slate-400 hover:text-red-600 transition-colors disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* One-time download option */}
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={oneTime}
                    onChange={(e) => setOneTime(e.target.checked)}
                    disabled={sendStatus === 'uploading'}
                    className="accent-[#F4511E] rounded"
                  />
                  <span>One-time transfer (auto-delete immediately after download)</span>
                </label>

                {/* Upload Progress */}
                {(sendStatus === 'uploading' || sendStatus === 'preparing') && (
                  <div className="space-y-2 rounded-2xl bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200/70 dark:border-orange-900/50 p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span>{STATUS_LABELS[sendStatus]}...</span>
                      <span className="tabular-nums text-[#F4511E]">{uploadProgress}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#FF6D00] via-[#F4511E] to-[#9333ea] transition-all duration-200"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {sendError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-300"
                  >
                    {sendError}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    disabled={selectedFiles.length === 0 || sendStatus === 'uploading' || sendStatus === 'preparing'}
                    onClick={handleSendFiles}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-3 shadow-[0_6px_18px_rgba(244,81,30,0.28)] transition-all"
                  >
                    {sendStatus === 'uploading' || sendStatus === 'preparing' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>
                      {sendStatus === 'uploading' ? 'Uploading...' : 'Send Files'}
                    </span>
                  </button>

                  {(sendStatus === 'uploading' || sendStatus === 'preparing') && (
                    <button
                      type="button"
                      onClick={handleCancelUploadOrSession}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold px-4 py-3 hover:bg-slate-50"
                    >
                      <X className="w-4 h-4" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              /* Active QR + 6-Digit Session Panel */
              <div className="space-y-5 text-center">
                <div className="rounded-2xl bg-gradient-to-b from-orange-50/80 to-white dark:from-slate-950 dark:to-slate-900 border border-orange-200/80 dark:border-slate-800 p-5 space-y-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#F4511E]">
                    QuickDrop Session Ready
                  </p>

                  {qrDataUrl && (
                    <div className="inline-block rounded-2xl bg-white p-3 shadow-md border border-slate-100">
                      <img
                        src={qrDataUrl}
                        alt="QuickDrop QR code"
                        className="w-44 h-44 sm:w-48 sm:h-48 mx-auto"
                      />
                    </div>
                  )}

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      6-Digit Pairing Code
                    </p>
                    <p className="mt-1 font-mono text-3xl sm:text-4xl font-extrabold tracking-[0.18em] text-slate-900 dark:text-white">
                      {formatCodeDisplay(senderSession.code)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(senderSession.code, 'code')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F4511E]/60 transition-colors"
                    >
                      {copiedType === 'code' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#F4511E]" />
                      )}
                      <span>{copiedType === 'code' ? 'Code Copied' : 'Copy Code'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(shareUrl, 'link')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F4511E]/60 transition-colors"
                    >
                      {copiedType === 'link' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5 text-[#F4511E]" />
                      )}
                      <span>{copiedType === 'link' ? 'Link Copied' : 'Copy Link'}</span>
                    </button>

                    {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                      <button
                        type="button"
                        onClick={handleNativeShare}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] text-white px-3.5 py-2 text-xs font-semibold shadow-xs"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <Clock className="w-3.5 h-3.5 text-[#F4511E]" />
                    <span className="tabular-nums">
                      {remainingMs > 0 ? `Expires in ${formatCountdown(remainingMs)}` : 'Session Expired'}
                    </span>
                    <span>•</span>
                    <span>{STATUS_LABELS[sendStatus] || sendStatus}</span>
                  </div>
                </div>

                {/* Session Files */}
                <ul className="text-left space-y-1.5">
                  {(senderSession.files || []).map((f) => (
                    <li
                      key={f.fileId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                        {f.name}
                      </span>
                      <span className="shrink-0 text-slate-400">{formatBytes(f.size)}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-2.5">
                  {sendStatus !== 'expired' && sendStatus !== 'cancelled' && sendStatus !== 'completed' && (
                    <button
                      type="button"
                      onClick={handleCancelUploadOrSession}
                      className="flex-1 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs font-semibold px-4 py-2.5 hover:bg-red-50"
                    >
                      Cancel Transfer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetSender}
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2.5 hover:bg-slate-50"
                  >
                    Send Another Batch
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* RECEIVE FILES CARD */}
          <div
            ref={receiveSectionRef}
            className="saas-card bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-[0_14px_40px_rgba(15,23,42,0.06)] p-5 sm:p-7 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif font-bold text-2xl text-slate-900 dark:text-white">
                  Receive Files
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Scan QR code, enter 6-digit code, or paste a transfer link
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60 px-3.5 py-1.5 text-xs font-semibold text-[#F4511E] hover:bg-orange-100/80 transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Scan QR</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleConnect();
              }}
              className="space-y-3"
            >
              <div>
                <label
                  htmlFor="quickdrop-code-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  6-Digit Code or Transfer Link
                </label>
                <input
                  id="quickdrop-code-input"
                  type="text"
                  value={receiveInput}
                  onChange={(e) => setReceiveInput(e.target.value)}
                  placeholder="e.g. 482 731 or https://..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-4 py-3 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#F4511E]"
                />
              </div>

              <button
                type="submit"
                disabled={receiveLoading || !receiveInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-black dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 disabled:opacity-50 text-white text-sm font-semibold px-5 py-3 shadow-sm transition-all"
              >
                {receiveLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{receiveLoading ? 'Connecting...' : 'Connect & View Files'}</span>
              </button>
            </form>

            {receiveError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-300"
              >
                {receiveError}
              </div>
            )}

            {receiverSession && (
              <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Connected to session {formatCodeDisplay(receiverSession.code)}</span>
                  </span>
                  {receiverSession.files?.length > 1 && (
                    <a
                      href={getQuickDropZipUrl(
                        receiverSession.sessionId,
                        receiverSession.downloadToken
                      )}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] text-white text-xs font-semibold px-3.5 py-2 shadow-xs"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                      <span>Download All (ZIP)</span>
                    </a>
                  )}
                </div>

                <ul className="space-y-2">
                  {(receiverSession.files || []).map((file) => {
                    const Icon = getFileIcon(file.name, file.mimeType);
                    return (
                      <li
                        key={file.fileId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon className="w-4 h-4 text-[#F4511E] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {file.name}
                            </p>
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              {formatBytes(file.size)}
                            </p>
                          </div>
                        </div>

                        <a
                          href={getQuickDropFileUrl(
                            receiverSession.sessionId,
                            file.fileId,
                            receiverSession.downloadToken
                          )}
                          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#F4511E] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 text-[#F4511E]" />
                          <span>Download</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* 3. How QuickDrop Works */}
        <section className="space-y-6">
          <div className="text-center max-w-[560px] mx-auto">
            <h2 className="font-serif font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              How <span className="saas-heading-accent">QuickDrop</span> Works
            </h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Move compressed or original files across your devices in four simple steps.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { step: '01', title: 'Select files', desc: 'Pick one or multiple files from your laptop or phone.' },
              { step: '02', title: 'Generate QR or code', desc: 'Upload to create a secure 5-minute transfer session.' },
              { step: '03', title: 'Scan or enter code', desc: 'Open QuickDrop on your second device and pair instantly.' },
              { step: '04', title: 'Download files', desc: 'Save individual files or download everything as a ZIP.' },
            ].map((item) => (
              <div
                key={item.step}
                className="saas-card rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-2"
              >
                <span className="inline-block text-[11px] font-extrabold tracking-wider text-[#F4511E] bg-orange-50 dark:bg-orange-950/40 px-2.5 py-0.5 rounded-full">
                  STEP {item.step}
                </span>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">{item.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Security & Compatibility */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-2">
            <ShieldCheck className="w-5 h-5 text-[#F4511E]" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Cryptographic Pairing
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Random session tokens, rate-limited 6-digit pairing lookups, and optional one-time
              burn-after-download protection.
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-2">
            <Clock className="w-5 h-5 text-[#F4511E]" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              5-Minute Auto-Expiry
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Sessions expire automatically after 5 minutes on the server and purge temporary
              files immediately.
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-2">
            <RefreshCw className="w-5 h-5 text-[#F4511E]" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Desktop &amp; Mobile Ready
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Works across Chrome, Edge, Android, and iOS browsers with responsive QR scanning or
              6-digit code entry.
            </p>
          </div>
        </section>

        {/* 5. FAQ */}
        <section className="max-w-[780px] mx-auto w-full space-y-4">
          <h2 className="font-serif font-bold text-2xl text-center text-slate-900 dark:text-white">
            QuickDrop FAQ
          </h2>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {QUICKDROP_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                      {item.q}
                    </span>
                    <Plus
                      className={`w-4 h-4 text-[#F4511E] shrink-0 transition-transform ${
                        isOpen ? 'rotate-45' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="px-5 pb-4 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <LandingFooterSection />

      <QuickDropQrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(rawValue) => {
          setScannerOpen(false);
          setReceiveInput(rawValue);
          handleConnect(rawValue);
        }}
      />
    </PageShell>
  );
}
