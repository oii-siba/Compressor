import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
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
  LogOut,
  Monitor,
  Music,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  UploadCloud,
  Video,
  X,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import LandingFooterSection from '../components/LandingFooterSection';
import QuickDropQrScannerModal from '../components/QuickDropQrScannerModal';
import QuickDropDeviceTransfer, { QuickDropFlightBridge } from '../components/QuickDropDeviceTransfer';
import { formatBytes } from '../utils/compressFile';
import {
  buildQuickDropShareUrl,
  cancelQuickDropSession,
  consumePendingQuickDropFiles,
  createQuickDropPairingSession,
  detectDeviceInfo,
  disconnectQuickDropReceiver,
  getQuickDropCapabilities,
  getQuickDropFileUrl,
  getQuickDropStatus,
  getQuickDropZipUrl,
  getSavedDeviceName,
  markQuickDropReceiverReady,
  parseQuickDropInput,
  requestQuickDropTransfer,
  resolveQuickDropSession,
  respondToQuickDropRequest,
  sendQuickDropHeartbeat,
  setSavedDeviceName,
  updateQuickDropSenderDevice,
  uploadQuickDropFiles,
} from '../services/quickdrop';

const STATUS_LABELS = {
  idle: 'Select Files',
  waiting: 'Ready to Send',
  connected: 'Ready to Send',
  request_pending: 'Waiting for Receiver Acceptance',
  accepted: 'Receiver Accepted • Ready to Send',
  declined: 'Declined',
  uploading: 'Sending',
  preparing: 'Sending',
  sending: 'Sending',
  transfer_completed: 'Transfer Completed',
  receiver_downloaded: 'Receiver Downloaded',
  completed: 'Transfer Completed',
  expired: 'Expired',
  cancelled: 'Cancelled',
  failed: 'Transfer Failed',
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
  const [fileUploadStates, setFileUploadStates] = useState([]);
  const [failedUploadIndex, setFailedUploadIndex] = useState(null);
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
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [localDevice, setLocalDevice] = useState(() => detectDeviceInfo());
  const localDeviceRef = useRef(localDevice);
  localDeviceRef.current = localDevice;
  const [editingDeviceName, setEditingDeviceName] = useState(false);
  const [deviceNameDraft, setDeviceNameDraft] = useState(() => getSavedDeviceName());
  const [openFaq, setOpenFaq] = useState(() => {
    try {
      const saved = localStorage.getItem('quickdrop_faq_open_index_v1');
      if (saved === null) return 0;
      const parsed = Number(saved);
      return Number.isInteger(parsed) && parsed >= -1 && parsed < QUICKDROP_FAQS.length
        ? parsed
        : 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('quickdrop_faq_open_index_v1', String(openFaq));
    } catch {
      // Ignore storage errors
    }
  }, [openFaq]);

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
    if (receiveLoading) return;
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
      setReceiveError('');
      setReceiveInput('');
      setReceiverSession(resolved);
    } catch (err) {
      setReceiveError(err?.message || 'Unable to connect to transfer session.');
    } finally {
      setReceiveLoading(false);
    }
  }, [receiveInput, receiveLoading]);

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

    let effectCancelled = false;
    const pollId = setInterval(async () => {
      if (effectCancelled || uploadAbortRef.current) return;
      try {
        const st = await getQuickDropStatus(senderSession.sessionId, senderSession.senderToken);
        if (effectCancelled || uploadAbortRef.current) return;

        const completedStates = new Set(['transfer_completed', 'receiver_downloaded', 'completed']);
        setSendStatus((prevStatus) => {
          if (prevStatus === 'failed' && st.status === 'sending') return 'failed';
          if (
            completedStates.has(prevStatus) &&
            !completedStates.has(st.status) &&
            st.status !== 'expired' &&
            st.status !== 'cancelled'
          ) {
            return prevStatus;
          }
          return st.status;
        });
        setSenderSession((prev) => {
          if (!prev) return prev;
          const keepCompleted =
            completedStates.has(prev.status) &&
            !completedStates.has(st.status) &&
            st.status !== 'expired' &&
            st.status !== 'cancelled';
          return {
            ...prev,
            files: keepCompleted && prev.files?.length ? prev.files : st.files,
            status: keepCompleted ? prev.status : st.status,
            receiver: st.receiver || null,
            senderDevice: st.senderDevice || prev.senderDevice,
          };
        });
        if (['expired', 'cancelled', 'completed', 'receiver_downloaded'].includes(st.status)) {
          clearInterval(pollId);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2500);

    return () => {
      effectCancelled = true;
      clearInterval(timerId);
      clearInterval(pollId);
    };
  }, [senderSession?.sessionId, senderSession?.senderToken, senderSession?.expiresAt, sendStatus]);

  // Receiver heartbeat + clean disconnect notification
  useEffect(() => {
    const sid = receiverSession?.sessionId;
    const token = receiverSession?.downloadToken;
    if (!sid || !token) return undefined;

    const pollIntervalMs =
      receiverSession?.status === 'accepted' || receiverSession?.status === 'sending'
        ? 1000
        : 2000;

    const hbId = setInterval(async () => {
      sendQuickDropHeartbeat(sid, token, localDeviceRef.current);
      try {
        const st = await getQuickDropStatus(sid, token);
        setReceiveError('');
        setReceiverSession((prev) =>
          prev
            ? {
                ...prev,
                status: st.status,
                files: st.files || prev.files,
                proposedFiles: st.proposedFiles || prev.proposedFiles,
                senderDevice: st.senderDevice || prev.senderDevice,
              }
            : prev
        );
      } catch (err) {
        const msg = String(err?.message || '');
        if (/not found|expired|410|404/i.test(msg)) {
          setReceiverSession(null);
          setReceiveError(msg || 'This QuickDrop session has expired or ended.');
        }
      }
    }, pollIntervalMs);

    const onPageHide = () => {
      disconnectQuickDropReceiver(sid, token);
    };
    window.addEventListener('pagehide', onPageHide);

    return () => {
      clearInterval(hbId);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [receiverSession?.sessionId, receiverSession?.downloadToken, receiverSession?.status]);

  const maxFileSizeBytes = capabilities?.maxFileSizeBytes || 4 * 1024 * 1024;

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    setSendError('');
    const oversized = [];
    const valid = [];
    for (const f of incoming) {
      if ((f.size || 0) > maxFileSizeBytes) {
        oversized.push(f.name || 'file');
      } else {
        valid.push(f);
      }
    }
    if (oversized.length > 0) {
      const limitLabel = formatBytes(maxFileSizeBytes);
      const preview = oversized.slice(0, 2).join(', ');
      const extra = oversized.length > 2 ? ` (+${oversized.length - 2} more)` : '';
      setSendError(
        `${preview}${extra} exceeded the ${limitLabel} per-file limit and ${
          oversized.length === 1 ? 'was' : 'were'
        } skipped.`
      );
    }
    if (valid.length === 0) return;
    setSelectedFiles((prev) => {
      const existingKeys = new Set(prev.map((f) => `${f.name}:${f.size}`));
      const next = [...prev];
      for (const f of valid) {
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
    if (selectedFiles.length === 0 || sendStatus === 'sending') return;
    setSendError('');

    try {
      if (!senderSession) {
        const created = await createQuickDropPairingSession({
          proposedFiles: selectedFiles,
          oneTime,
        });
        setSenderSession(created);
        setRemainingMs(Math.max(0, created.expiresAt - Date.now()));
        setSendStatus(created.status || 'waiting');
      } else {
        const reqRes = await requestQuickDropTransfer(
          senderSession.sessionId,
          senderSession.senderToken,
          selectedFiles,
          oneTime
        );
        setSenderSession((prev) =>
          prev ? { ...prev, status: reqRes.status, proposedFiles: reqRes.proposedFiles } : prev
        );
        setSendStatus(reqRes.status || 'waiting');
      }
    } catch (err) {
      setSendStatus('failed');
      setSendError(err?.message || 'Unable to send transfer request.');
    }
  };

  const runSequentialUpload = async (startIndex = 0) => {
    if (!senderSession?.sessionId || !senderSession?.senderToken || selectedFiles.length === 0) return;

    setSendError('');
    setFailedUploadIndex(null);
    if (startIndex === 0) {
      setUploadProgress(0);
    }
    setFileUploadStates((prev) =>
      selectedFiles.map((f, idx) =>
        idx < startIndex && prev[idx]?.status === 'uploaded'
          ? prev[idx]
          : {
              name: f.name,
              size: f.size,
              progress: 0,
              status: idx === startIndex ? 'uploading' : 'pending',
            }
      )
    );
    setSendStatus('sending');

    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      const uploaded = await uploadQuickDropFiles({
        sessionId: senderSession.sessionId,
        senderToken: senderSession.senderToken,
        files: selectedFiles,
        startIndex,
        signal: controller.signal,
        onProgress: (pct) => {
          setUploadProgress(pct);
        },
        onFileProgress: ({ index, progress, status, error }) => {
          setFileUploadStates((prev) =>
            prev.map((item, idx) =>
              idx === index ? { ...item, progress, status, error: error || '' } : item
            )
          );
        },
      });
      setSenderSession((prev) =>
        prev
          ? {
              ...prev,
              status: uploaded?.status || 'transfer_completed',
              files: uploaded?.files || [],
            }
          : prev
      );
      setSendStatus(uploaded?.status || 'transfer_completed');
    } catch (err) {
      if (err?.name === 'AbortError') {
        setSendStatus('cancelled');
        setSendError('Transfer was cancelled.');
      } else {
        setFailedUploadIndex(Number.isInteger(err?.failedIndex) ? err.failedIndex : startIndex);
        setSendStatus('failed');
        setSendError(err?.message || 'Failed to transfer files.');
      }
    } finally {
      uploadAbortRef.current = null;
    }
  };

  const handleConfirmSend = async () => {
    if (sendStatus !== 'accepted') return;
    await runSequentialUpload(0);
  };

  const handleRetryUpload = async () => {
    if (sendStatus !== 'failed') return;
    await runSequentialUpload(Number.isInteger(failedUploadIndex) ? failedUploadIndex : 0);
  };

  const handleReceiverDecision = async (decision) => {
    if (!receiverSession?.sessionId || !receiverSession?.downloadToken) return;
    setReceiveError('');
    setReceiveLoading(true);
    try {
      const res = await respondToQuickDropRequest(
        receiverSession.sessionId,
        receiverSession.downloadToken,
        decision
      );
      setReceiverSession((prev) => (prev ? { ...prev, status: res.status } : prev));
    } catch (err) {
      setReceiveError(err?.message || 'Unable to respond to transfer request.');
    } finally {
      setReceiveLoading(false);
    }
  };

  const handleReceiverDone = () => {
    setReceiverSession(null);
    setReceiveInput('');
    setReceiveError('');
    setConfirmDisconnectOpen(false);
  };

  const handleReceiveMoreFiles = async () => {
    if (!receiverSession?.sessionId || !receiverSession?.downloadToken) return;
    setReceiveError('');
    setReceiveLoading(true);
    try {
      const res = await markQuickDropReceiverReady(
        receiverSession.sessionId,
        receiverSession.downloadToken
      );
      setReceiverSession((prev) =>
        prev
          ? {
              ...prev,
              status: res.status || 'connected',
              proposedFiles: [],
              files: [],
            }
          : prev
      );
    } catch (err) {
      setReceiveError(err?.message || 'Unable to reset receiver state.');
    } finally {
      setReceiveLoading(false);
    }
  };

  const handleConfirmDisconnect = () => {
    if (receiverSession?.sessionId && receiverSession?.downloadToken) {
      disconnectQuickDropReceiver(
        receiverSession.sessionId,
        receiverSession.downloadToken
      );
    }
    setConfirmDisconnectOpen(false);
    setReceiverSession(null);
    setReceiveInput('');
    setReceiveError('');
  };

  const handleCancelUploadOrSession = async () => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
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
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
    }
    if (
      senderSession?.sessionId &&
      senderSession?.senderToken &&
      ['waiting', 'connected', 'request_pending', 'accepted', 'sending', 'failed'].includes(
        sendStatus
      )
    ) {
      cancelQuickDropSession(senderSession.sessionId, senderSession.senderToken).catch(() => {});
    }
    setSenderSession(null);
    setSelectedFiles([]);
    setUploadProgress(0);
    setFileUploadStates([]);
    setFailedUploadIndex(null);
    setSendStatus('idle');
    setSendError('');
    setQrDataUrl('');
  };

  const handleSaveDeviceName = (e) => {
    e?.preventDefault?.();
    setSavedDeviceName(deviceNameDraft);
    const updated = detectDeviceInfo();
    setLocalDevice(updated);
    setDeviceNameDraft(getSavedDeviceName());
    setEditingDeviceName(false);
    if (senderSession?.sessionId && senderSession?.senderToken) {
      setSenderSession((prev) => (prev ? { ...prev, senderDevice: updated } : prev));
      updateQuickDropSenderDevice(senderSession.sessionId, senderSession.senderToken, updated);
    }
    if (receiverSession?.sessionId && receiverSession?.downloadToken) {
      sendQuickDropHeartbeat(receiverSession.sessionId, receiverSession.downloadToken, updated);
    }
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
      <div className="saas-section-reveal max-w-[1060px] w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-8 pb-8 space-y-9 sm:space-y-11">
        {/* 1. Hero Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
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

            {/* Compact Custom Device Name Control */}
            <div className="pt-1 flex flex-wrap items-center justify-center lg:justify-start gap-2">
              {!editingDeviceName ? (
                <div className="inline-flex items-center gap-2 rounded-full bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 px-3 py-1 text-[11.5px] text-slate-600 dark:text-slate-300 shadow-2xs">
                  <span className="truncate max-w-[230px]">
                    Device: <strong className="text-slate-900 dark:text-white">{localDevice.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDeviceNameDraft(getSavedDeviceName() || localDevice.name);
                      setEditingDeviceName(true);
                    }}
                    className="inline-flex items-center gap-1 text-[#F4511E] hover:underline font-semibold shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Rename</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSaveDeviceName}
                  className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-orange-200 dark:border-slate-700 px-2.5 py-1.5 shadow-sm"
                >
                  <input
                    type="text"
                    value={deviceNameDraft}
                    onChange={(e) => setDeviceNameDraft(e.target.value)}
                    placeholder={`My ${localDevice.label}`}
                    maxLength={48}
                    className="w-44 sm:w-52 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#F4511E]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#F4511E] text-white px-2.5 py-1 text-[11px] font-semibold hover:brightness-105"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingDeviceName(false)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Dynamic Device Transfer Visualization */}
          <div className="lg:col-span-5">
            {senderSession || receiverSession || sendStatus === 'uploading' || sendStatus === 'preparing' ? (
              (() => {
                const isReceiverView = !senderSession && Boolean(receiverSession);
                const arrivedFiles = receiverSession?.files || [];
                const proposedFiles = receiverSession?.proposedFiles || [];
                const receiverMappedFiles = isReceiverView
                  ? (proposedFiles.length ? proposedFiles : arrivedFiles).map((pf, idx) => {
                      const arrived = arrivedFiles[idx];
                      return {
                        ...pf,
                        ...(arrived || {}),
                        fileId: arrived?.fileId || pf.fileId || String(idx),
                        uploadStatus: arrived
                          ? 'uploaded'
                          : receiverSession?.status === 'sending' && idx === arrivedFiles.length
                            ? 'uploading'
                            : 'pending',
                        downloaded: Boolean(arrived?.downloaded),
                      };
                    })
                  : [];
                const receiverProgress =
                  isReceiverView && proposedFiles.length > 0
                    ? Math.round((arrivedFiles.length / proposedFiles.length) * 100)
                    : 0;

                return (
                  <QuickDropDeviceTransfer
                    senderDevice={
                      senderSession?.senderDevice ||
                      receiverSession?.senderDevice ||
                      localDevice
                    }
                    receiver={
                      senderSession
                        ? senderSession.receiver || null
                        : receiverSession
                          ? { ...localDevice, connected: true }
                          : null
                    }
                    status={
                      senderSession
                        ? sendStatus
                        : receiverSession?.status === 'sending'
                          ? 'downloading'
                          : receiverSession?.status || sendStatus
                    }
                    files={
                      senderSession
                        ? senderSession.files?.length
                          ? senderSession.files
                          : selectedFiles.map((f, idx) => {
                              const uploadState = fileUploadStates[idx];
                              return {
                                fileId: String(idx),
                                name: f.name,
                                size: f.size,
                                mimeType: f.type,
                                rawFile: f,
                                uploadStatus: uploadState?.status || 'pending',
                                uploadProgress: uploadState?.progress ?? 0,
                                downloaded: uploadState?.status === 'uploaded',
                              };
                            })
                        : isReceiverView
                          ? receiverMappedFiles
                          : selectedFiles.map((f, idx) => ({
                              fileId: String(idx),
                              name: f.name,
                              size: f.size,
                              mimeType: f.type,
                              rawFile: f,
                              downloaded: false,
                            }))
                    }
                    uploadProgress={isReceiverView ? receiverProgress : uploadProgress}
                    code={senderSession?.code || receiverSession?.code}
                  />
                );
              })()
            ) : (
            <div className="relative">
              {/* Soft orange-purple ambient glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 rounded-[32px] bg-gradient-to-tr from-orange-400/20 via-pink-400/10 to-purple-500/20 dark:from-orange-500/15 dark:to-purple-500/15 blur-2xl"
              />

              {/* Glassmorphism transfer showcase card */}
              <div className="relative rounded-[28px] bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border border-white/90 dark:border-slate-700/80 ring-1 ring-orange-200/50 dark:ring-slate-700/50 p-5 sm:p-7 shadow-[0_24px_60px_rgba(244,81,30,0.12),0_10px_28px_rgba(15,23,42,0.06)] overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-br from-orange-50/60 via-white/40 to-purple-50/60 dark:from-orange-950/15 dark:via-slate-900/40 dark:to-purple-950/20"
                />

                <div className="relative flex items-center justify-between gap-2.5 sm:gap-4">
                  {/* Local Detected Device Mini-Card */}
                  {(() => {
                    const LocalIcon =
                      localDevice.type === 'desktop'
                        ? Monitor
                        : localDevice.type === 'smartphone'
                          ? Smartphone
                          : localDevice.type === 'tablet'
                            ? Tablet
                            : Laptop;
                    return (
                      <div className="flex-1 min-w-0 rounded-[22px] bg-white/95 dark:bg-slate-950/90 border border-orange-100/90 dark:border-slate-800 p-4 sm:p-5 shadow-[0_10px_26px_rgba(244,81,30,0.08)] text-center gentle-bob motion-reduce:animate-none">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-50 to-orange-100/80 dark:from-orange-950/60 dark:to-orange-900/30 ring-1 ring-orange-200/60 dark:ring-orange-800/50 text-[#F4511E] flex items-center justify-center mx-auto mb-2.5 shadow-xs">
                          <LocalIcon className="w-5 h-5" />
                        </div>
                        <p className="text-[13px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
                          {localDevice.label}
                        </p>
                        <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate mt-0.5">
                          {localDevice.name}
                        </p>
                        <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                          This Device
                        </p>
                      </div>
                    );
                  })()}

                  {/* Animated Transfer Bridge */}
                  <div className="flex flex-col items-center gap-1 px-1 shrink-0">
                    <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#FF6D00] via-[#F4511E] to-[#9333ea] text-white font-mono text-[11px] font-extrabold tracking-[0.15em] shadow-[0_6px_18px_rgba(244,81,30,0.34)] ring-1 ring-white/30">
                      482 731
                    </span>

                    <QuickDropFlightBridge animState="IDLE" />
                  </div>

                  {/* Target Device Mini-Card */}
                  <div
                    style={{ animationDelay: '0.8s' }}
                    className="flex-1 min-w-0 rounded-[22px] bg-white/95 dark:bg-slate-950/90 border border-purple-100/90 dark:border-slate-800 p-4 sm:p-5 shadow-[0_10px_26px_rgba(147,51,234,0.08)] text-center gentle-bob motion-reduce:animate-none"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-50 to-purple-100/80 dark:from-purple-950/60 dark:to-purple-900/30 ring-1 ring-purple-200/60 dark:ring-purple-800/50 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto mb-2.5 shadow-xs">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <p className="text-[13px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
                      Target Device
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                      Scan &amp; Save
                    </p>
                  </div>
                </div>
              </div>
            </div>
            )}
          </div>
        </section>

        {/* 2. Compact Two-Column Send & Receive Workspace */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* SEND FILES CARD */}
          <div
            ref={sendSectionRef}
            className="lg:col-span-6 saas-card bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-[0_12px_32px_rgba(15,23,42,0.06)] p-4 sm:p-5 space-y-3.5 min-w-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-serif font-bold text-xl sm:text-[22px] text-slate-900 dark:text-white leading-tight">
                  Send Files
                </h2>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Up to 10 files • Max {formatBytes(maxFileSizeBytes)} per file
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {senderSession && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      senderSession.receiver?.connected
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                        : senderSession.receiver && !senderSession.receiver.connected
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/60 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        senderSession.receiver?.connected
                          ? 'bg-emerald-500 animate-pulse motion-reduce:animate-none'
                          : senderSession.receiver && !senderSession.receiver.connected
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                      }`}
                    />
                    <span>
                      {senderSession.receiver?.connected
                        ? 'Receiver Connected'
                        : senderSession.receiver && !senderSession.receiver.connected
                          ? 'Disconnected'
                          : 'No Receiver Yet'}
                    </span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#F4511E]">
                  {STATUS_LABELS[sendStatus] || 'Ready'}
                </span>
              </div>
            </div>

            {!senderSession || sendStatus === 'declined' ? (
              <>
                {/* Compact Dropzone */}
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
                  className={`rounded-2xl border-2 border-dashed p-4 sm:p-5 text-center cursor-pointer transition-all ${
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
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FF6D00] to-[#F4511E] text-white flex items-center justify-center mx-auto mb-2 shadow-[0_6px_16px_rgba(244,81,30,0.26)]">
                    <UploadCloud className="w-5 h-5" />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                    Drag &amp; drop files here, or tap to select
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Images, PDFs, videos, archives &amp; docs • Max {formatBytes(maxFileSizeBytes)}/file
                  </p>
                </div>

                {/* Selected File List & Summary */}
                {selectedFiles.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {selectedFiles.length}/10 {selectedFiles.length === 1 ? 'file' : 'files'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span>Total: <strong className="text-slate-700 dark:text-slate-200">{formatBytes(totalSelectedSize)}</strong></span>
                        <span aria-hidden="true">•</span>
                        <span>Max {formatBytes(maxFileSizeBytes)}/file</span>
                      </div>
                    </div>

                    <ul className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                      {selectedFiles.map((file, idx) => {
                        const Icon = getFileIcon(file.name, file.type);
                        return (
                          <li
                            key={`${file.name}-${file.size}-${idx}`}
                            className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-2.5 py-2 min-w-0"
                          >
                            <div className="w-7 h-7 rounded-lg bg-orange-50 dark:bg-orange-950/40 flex items-center justify-center shrink-0">
                              <Icon className="w-3.5 h-3.5 text-[#F4511E]" />
                            </div>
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
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-40 shrink-0"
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
                <label className="flex items-center gap-2 text-[11.5px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={oneTime}
                    onChange={(e) => setOneTime(e.target.checked)}
                    disabled={sendStatus === 'uploading'}
                    className="accent-[#F4511E] rounded shrink-0"
                  />
                  <span>One-time transfer (auto-delete after download)</span>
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
                    disabled={selectedFiles.length === 0 || sendStatus === 'sending'}
                    onClick={handleSendFiles}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-3 shadow-[0_6px_18px_rgba(244,81,30,0.28)] transition-all"
                  >
                    <Send className="w-4 h-4" />
                    <span>{sendStatus === 'declined' ? 'Resend Transfer Request' : 'Send Files'}</span>
                  </button>
                </div>
              </>
            ) : (
              /* Active Session + Receiver Acceptance + Sender Confirmation Panel */
              <div className="space-y-3.5 text-center">
                {sendStatus === 'accepted' && (
                  <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 p-3.5 space-y-2.5 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Receiver Accepted • Ready to Send</span>
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {selectedFiles.length} {selectedFiles.length === 1 ? 'file' : 'files'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {senderSession.receiver?.label || 'Receiver'} accepted your request. Click below to start sending.
                    </p>
                    <button
                      type="button"
                      disabled={!senderSession.receiver?.connected}
                      onClick={handleConfirmSend}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 shadow-[0_8px_20px_rgba(244,81,30,0.3)] transition-all"
                    >
                      <Send className="w-4 h-4" />
                      <span>
                        {senderSession.receiver?.connected
                          ? 'Confirm to Send'
                          : 'Waiting for Receiver to Reconnect...'}
                      </span>
                    </button>
                  </div>
                )}

                {sendStatus === 'sending' && (
                  <div className="space-y-3 rounded-2xl bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200/70 dark:border-orange-900/50 p-4 text-left">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span>
                        {(() => {
                          const uploadingIdx = fileUploadStates.findIndex((f) => f.status === 'uploading');
                          const uploadedCount = fileUploadStates.filter((f) => f.status === 'uploaded').length;
                          const currentNum =
                            uploadingIdx >= 0
                              ? uploadingIdx + 1
                              : Math.min(selectedFiles.length, uploadedCount + 1);
                          return `Sending ${currentNum} of ${selectedFiles.length} to ${
                            senderSession.receiver?.label || 'receiver'
                          }...`;
                        })()}
                      </span>
                      <span className="tabular-nums text-[#F4511E]">{uploadProgress}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#FF6D00] via-[#F4511E] to-[#9333ea] transition-all duration-200"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    {fileUploadStates.length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {fileUploadStates.map((item, idx) => (
                          <li key={`${item.name}-${idx}`} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                {item.name}
                              </span>
                              <span
                                className={`shrink-0 font-semibold tabular-nums ${
                                  item.status === 'uploaded'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : item.status === 'uploading'
                                      ? 'text-[#F4511E]'
                                      : 'text-slate-400'
                                }`}
                              >
                                {item.status === 'uploaded'
                                  ? 'Sent'
                                  : item.status === 'uploading'
                                    ? `${item.progress}%`
                                    : 'Waiting'}
                              </span>
                            </div>
                            <div className="h-1 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-150 ${
                                  item.status === 'uploaded'
                                    ? 'bg-emerald-500'
                                    : 'bg-gradient-to-r from-[#FF6D00] to-[#F4511E]'
                                }`}
                                style={{ width: `${item.status === 'uploaded' ? 100 : item.progress}%` }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {sendStatus === 'failed' && sendError && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-4 space-y-3 text-left"
                  >
                    <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                      {sendError}
                    </p>
                    {fileUploadStates.length > 0 && (
                      <ul className="space-y-1 text-[11px]">
                        {fileUploadStates.map((item, idx) => (
                          <li key={`${item.name}-${idx}`} className="flex items-center justify-between gap-2">
                            <span className="truncate text-slate-700 dark:text-slate-200">{item.name}</span>
                            <span
                              className={
                                item.status === 'uploaded'
                                  ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                                  : item.status === 'failed'
                                    ? 'font-semibold text-red-600 dark:text-red-400'
                                    : 'text-slate-400'
                              }
                            >
                              {item.status === 'uploaded'
                                ? 'Sent'
                                : item.status === 'failed'
                                  ? 'Failed'
                                  : 'Pending'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <button
                      type="button"
                      onClick={handleRetryUpload}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:brightness-105 text-white text-xs font-semibold px-4 py-2.5 shadow-xs transition-all"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        Retry{' '}
                        {Number.isInteger(failedUploadIndex) && failedUploadIndex > 0
                          ? `from File ${failedUploadIndex + 1}`
                          : 'Upload'}
                      </span>
                    </button>
                  </div>
                )}

                {(sendStatus === 'transfer_completed' || sendStatus === 'receiver_downloaded') && (
                  <div className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-4 flex items-center justify-between gap-2 text-left">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          Files Sent Successfully
                        </p>
                        <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                          {sendStatus === 'receiver_downloaded'
                            ? 'Receiver has downloaded all files.'
                            : 'Files delivered and ready for receiver to download.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-2xl bg-gradient-to-b from-orange-50/80 to-white dark:from-slate-950 dark:to-slate-900 border border-orange-200/80 dark:border-slate-800 p-4 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#F4511E]">
                    QuickDrop Session Ready
                  </p>

                  {qrDataUrl && (
                    <div className="inline-block rounded-2xl bg-white p-2.5 shadow-sm border border-slate-100">
                      <img
                        src={qrDataUrl}
                        alt="QuickDrop QR code"
                        className="w-36 h-36 sm:w-40 sm:h-40 mx-auto"
                      />
                    </div>
                  )}

                  <div>
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      6-Digit Pairing Code
                    </p>
                    <p className="mt-0.5 font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.18em] text-slate-900 dark:text-white">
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
                <ul className="text-left space-y-1 max-h-36 overflow-y-auto pr-1">
                  {(senderSession.files?.length ? senderSession.files : senderSession.proposedFiles || []).map((f) => (
                    <li
                      key={f.fileId || f.name}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 px-3 py-1.5 text-xs min-w-0"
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
            className="lg:col-span-6 saas-card bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-[0_12px_32px_rgba(15,23,42,0.06)] p-4 sm:p-5 space-y-3.5 min-w-0"
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h2 className="font-serif font-bold text-xl sm:text-[22px] text-slate-900 dark:text-white leading-tight">
                  Receive Files
                </h2>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Scan QR, enter 6-digit code, or paste link
                </p>
              </div>
              {!receiverSession && (
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60 px-3 py-1 text-[11.5px] font-semibold text-[#F4511E] hover:bg-orange-100/80 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Scan QR</span>
                </button>
              )}
            </div>

            {!receiverSession && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleConnect();
              }}
              className="space-y-2.5"
            >
              <div>
                <label
                  htmlFor="quickdrop-code-input"
                  className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  6-Digit Code or Transfer Link
                </label>
                <input
                  id="quickdrop-code-input"
                  type="text"
                  value={receiveInput}
                  onChange={(e) => {
                    setReceiveInput(e.target.value);
                    if (receiveError) setReceiveError('');
                  }}
                  placeholder="e.g. 482 731 or https://..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#F4511E]"
                />
              </div>

              <button
                type="submit"
                disabled={receiveLoading || !receiveInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-black dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 shadow-sm transition-all"
              >
                {receiveLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{receiveLoading ? 'Connecting...' : 'Connect & View Files'}</span>
              </button>
            </form>
            )}

            {receiveError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-300"
              >
                {receiveError}
              </div>
            )}

            {receiverSession && (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Connected to {receiverSession.senderDevice?.label || 'Sender'} ({formatCodeDisplay(receiverSession.code)})
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleReceiverDone}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnectOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/20 hover:bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400 transition-colors"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Disconnect</span>
                    </button>
                  </div>
                </div>

                {receiverSession.status === 'connected' &&
                  (receiverSession.proposedFiles?.length || 0) === 0 && (
                    <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-3.5 text-center space-y-0.5">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Ready to Receive Files
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Waiting for {receiverSession.senderDevice?.label || 'the sender'} to send a new transfer request.
                      </p>
                    </div>
                  )}

                {/* Incoming Transfer Request Card */}
                {(receiverSession.status === 'request_pending' ||
                  (receiverSession.status === 'connected' &&
                    (receiverSession.proposedFiles?.length || 0) > 0)) && (
                  <div className="rounded-2xl bg-gradient-to-br from-orange-50/90 to-purple-50/60 dark:from-slate-950 dark:to-slate-900 border border-orange-200 dark:border-orange-800/70 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Incoming Request from {receiverSession.senderDevice?.label || 'Sender'}
                      </p>
                      <span className="text-[11px] font-semibold text-[#F4511E]">
                        {receiverSession.proposedFiles?.length || 0}{' '}
                        {(receiverSession.proposedFiles?.length || 0) === 1 ? 'file' : 'files'} •{' '}
                        {formatBytes(
                          (receiverSession.proposedFiles || []).reduce((s, f) => s + (f.size || 0), 0)
                        )}
                      </span>
                    </div>

                    <ul className="space-y-1 max-h-36 overflow-y-auto pr-1">
                      {(receiverSession.proposedFiles || []).map((pf, idx) => (
                        <li
                          key={pf.fileId || `${pf.name}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white/80 dark:bg-slate-900/80 px-2.5 py-1.5 text-xs min-w-0"
                        >
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                            {pf.name}
                          </span>
                          <span className="shrink-0 text-slate-400">{formatBytes(pf.size)}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={receiveLoading}
                        onClick={() => handleReceiverDecision('accept')}
                        className="flex-1 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] text-white text-xs font-semibold px-4 py-2 shadow-sm"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={receiveLoading}
                        onClick={() => handleReceiverDecision('decline')}
                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                )}

                {receiverSession.status === 'accepted' && (
                  <div className="rounded-xl bg-orange-50/70 dark:bg-orange-950/25 border border-orange-200/80 dark:border-orange-900/60 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                    Request accepted. Waiting for sender to click <strong>Confirm to Send</strong>...
                  </div>
                )}

                {receiverSession.status === 'sending' && (
                  <div className="rounded-xl bg-purple-50/70 dark:bg-purple-950/25 border border-purple-200/80 dark:border-purple-800/60 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-purple-800 dark:text-purple-200">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Receiving incoming files from sender...</span>
                  </div>
                )}

                {receiverSession.status === 'declined' && (
                  <div className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    You declined this transfer request.
                  </div>
                )}

                {(receiverSession.status === 'transfer_completed' ||
                  receiverSession.status === 'receiver_downloaded') && (
                  <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>File Received Successfully</span>
                    </span>
                    {receiverSession.files?.length > 1 && (
                      <a
                        href={getQuickDropZipUrl(
                          receiverSession.sessionId,
                          receiverSession.downloadToken
                        )}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#FF6D00] to-[#F4511E] text-white text-[11.5px] font-semibold px-3 py-1.5 shadow-xs"
                      >
                        <FileArchive className="w-3.5 h-3.5" />
                        <span>Download All (ZIP)</span>
                      </a>
                    )}
                  </div>
                )}

                {(receiverSession.files || []).length > 0 && (
                <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {(receiverSession.files || []).map((file) => {
                    const Icon = getFileIcon(file.name, file.mimeType);
                    return (
                      <li
                        key={file.fileId}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2 min-w-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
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
                          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#F4511E] px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 text-[#F4511E]" />
                          <span>Download</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
                )}

                {(receiverSession.status === 'transfer_completed' ||
                  receiverSession.status === 'receiver_downloaded') && (
                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={receiveLoading}
                      onClick={handleReceiveMoreFiles}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:brightness-105 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 shadow-[0_6px_16px_rgba(244,81,30,0.26)] transition-all"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Receive More Files</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReceiverDone}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold px-4 py-2.5 transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Done / Back to QuickDrop</span>
                    </button>
                  </div>
                )}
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
                    aria-expanded={isOpen}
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

      {confirmDisconnectOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Disconnect QuickDrop session"
          onClick={() => setConfirmDisconnectOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 className="font-serif font-bold text-lg text-slate-900 dark:text-white">
                Disconnect Device?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                This will end your current QuickDrop pairing with{' '}
                {receiverSession?.senderDevice?.label || 'the sender'}. You can reconnect anytime
                using a QR code or 6-digit code.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDisconnectOpen(false)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2.5"
              >
                Keep Connected
              </button>
              <button
                type="button"
                onClick={handleConfirmDisconnect}
                className="flex-1 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-4 py-2.5"
              >
                Disconnect
              </button>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
