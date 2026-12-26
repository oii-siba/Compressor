import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Check,
  CheckCircle2,
  FileArchive,
  FileText,
  Image as ImageIcon,
  Laptop,
  Monitor,
  Music,
  Smartphone,
  Tablet,
  Video,
  WifiOff,
} from 'lucide-react';
import { formatBytes } from '../utils/compressFile';

function getDeviceIcon(type) {
  switch (type) {
    case 'desktop':
      return Monitor;
    case 'smartphone':
      return Smartphone;
    case 'tablet':
      return Tablet;
    case 'laptop':
    default:
      return Laptop;
  }
}

function getFileIcon(name = '', mime = '') {
  const lower = String(name).toLowerCase();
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

function isImageFile(name = '', mime = '') {
  return (
    String(mime).startsWith('image/') ||
    /\.(png|jpe?g|webp|avif|gif|bmp|svg)$/i.test(String(name))
  );
}

function isPdfFile(name = '', mime = '') {
  return String(mime) === 'application/pdf' || /\.pdf$/i.test(String(name));
}

function isArchiveFile(name = '', mime = '') {
  return (
    /zip|rar|tar|7z|gzip/i.test(String(mime)) ||
    /\.(zip|gz|tar|rar|7z)$/i.test(String(name))
  );
}

function FlyingFileCard({ file, thumbUrl }) {
  const Icon = getFileIcon(file?.name, file?.mimeType);
  const showThumb = Boolean(thumbUrl && isImageFile(file?.name, file?.mimeType));
  const pdf = isPdfFile(file?.name, file?.mimeType);
  const archive = isArchiveFile(file?.name, file?.mimeType);

  return (
    <>
      {showThumb ? (
        <img
          src={thumbUrl}
          alt={file?.name || 'File'}
          className="w-5 h-5 rounded-md object-cover border border-orange-200/80 dark:border-orange-800/70 shrink-0"
        />
      ) : pdf ? (
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-red-50 dark:bg-red-950/60 border border-red-200/80 dark:border-red-800/60 text-[8px] font-extrabold text-red-600 dark:text-red-300 shrink-0">
          PDF
        </span>
      ) : archive ? (
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-purple-50 dark:bg-purple-950/60 border border-purple-200/80 dark:border-purple-800/60 text-purple-600 dark:text-purple-300 shrink-0">
          <FileArchive className="w-3 h-3" />
        </span>
      ) : (
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-orange-50 dark:bg-orange-950/60 border border-orange-200/80 dark:border-orange-800/60 text-[#F4511E] shrink-0">
          <Icon className="w-3 h-3" />
        </span>
      )}
      {file?.name && (
        <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[74px]">
          {file.name}
        </span>
      )}
    </>
  );
}

const H_CURVE = {
  p0: { x: 4, y: 32 },
  p1: { x: 32, y: 8 },
  p2: { x: 86, y: 44 },
  p3: { x: 116, y: 20 },
};

const V_CURVE = {
  p0: { x: 28, y: 4 },
  p1: { x: 46, y: 22 },
  p2: { x: 10, y: 42 },
  p3: { x: 28, y: 60 },
};

function evalCubicBezier(curve, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;

  const x =
    uuu * curve.p0.x +
    3 * uu * t * curve.p1.x +
    3 * u * tt * curve.p2.x +
    ttt * curve.p3.x;
  const y =
    uuu * curve.p0.y +
    3 * uu * t * curve.p1.y +
    3 * u * tt * curve.p2.y +
    ttt * curve.p3.y;

  const dx =
    3 * uu * (curve.p1.x - curve.p0.x) +
    6 * u * t * (curve.p2.x - curve.p1.x) +
    3 * tt * (curve.p3.x - curve.p2.x);
  const dy =
    3 * uu * (curve.p1.y - curve.p0.y) +
    6 * u * t * (curve.p2.y - curve.p1.y) +
    3 * tt * (curve.p3.y - curve.p2.y);

  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { x, y, angle };
}

export function QuickDropFlightBridge({
  animState = 'IDLE', // 'IDLE' | 'CONNECTING' | 'SENDING' | 'RECEIVING' | 'COMPLETED' | 'ERROR'
  uploadProgress = 0,
  activeFile = null,
}) {
  const gradId = useId();
  const progressRef = useRef(uploadProgress);
  progressRef.current = uploadProgress;
  const activeFileKey = `${activeFile?.fileId || ''}:${activeFile?.name || ''}`;

  const [flightPos, setFlightPos] = useState(null);
  const [thumbUrl, setThumbUrl] = useState('');

  useEffect(() => {
    const raw = activeFile?.rawFile;
    if (!raw || !isImageFile(activeFile?.name, activeFile?.mimeType)) {
      setThumbUrl('');
      return undefined;
    }
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return undefined;
    }
    const url = URL.createObjectURL(raw);
    setThumbUrl(url);
    return () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    };
  }, [activeFile?.rawFile, activeFile?.name, activeFile?.mimeType]);

  useEffect(() => {
    const isFlying = animState === 'SENDING' || animState === 'RECEIVING';
    if (!isFlying) {
      setFlightPos(null);
      return undefined;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      const ratio = Math.max(0.08, Math.min(0.92, (progressRef.current || 50) / 100));
      const hPt = evalCubicBezier(H_CURVE, ratio);
      const vPt = evalCubicBezier(V_CURVE, ratio);
      setFlightPos({
        hx: hPt.x,
        hy: hPt.y,
        hAngle: 0,
        vx: vPt.x,
        vy: vPt.y,
        vAngle: 0,
        opacity: 1,
        scale: 1,
        trail: [],
      });
      return undefined;
    }

    let rafId = 0;
    let t = 0.04; // Always start from the Laptop side
    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = now - startTime;
      const realRatio = Math.max(0, Math.min(1, (progressRef.current || 0) / 100));

      if (animState === 'RECEIVING') {
        t = Math.min(0.98, t + dt * 1.15);
      } else {
        // Continuous bird flight from Laptop (0.04) -> Phone (0.98)
        // Never freezes in the middle even if uploadProgress pauses between chunks
        const minSpeed = 0.68; // ~1.4s full flight
        const catchup = realRatio > t ? (realRatio - t) * 2.2 : 0;
        t += dt * (minSpeed + catchup);
        if (t > 1.04) {
          // Loop smoothly from Laptop again if upload is still in progress
          t = 0.04;
        }
      }

      const clampedT = Math.max(0.03, Math.min(0.98, t));

      // Fade in smoothly near Laptop and glide/tuck in near Phone
      const edgeFade =
        clampedT < 0.1
          ? Math.min(1, (clampedT - 0.02) / 0.08)
          : clampedT > 0.9
            ? Math.max(0.25, (1.0 - clampedT) / 0.1)
            : 1;
      const scale = clampedT > 0.9 ? 0.85 + 0.15 * Math.max(0, (1 - clampedT) / 0.1) : 1;

      // Bird-like wing-beat flutter & direction-based tilt
      const flutter = Math.sin(elapsed * 0.012);
      const wingTilt = flutter * 4.5;
      const hBase = evalCubicBezier(H_CURVE, clampedT);
      const vBase = evalCubicBezier(V_CURVE, clampedT);

      const trail = [0.07, 0.14, 0.21]
        .map((offset, idx) => {
          const tt = clampedT - offset;
          if (tt <= 0.03) return null;
          const hs = evalCubicBezier(H_CURVE, tt);
          const vs = evalCubicBezier(V_CURVE, tt);
          const trailFlutter = Math.sin(elapsed * 0.012 - (idx + 1) * 0.65);
          const opacities = [0.5, 0.3, 0.15];
          const scales = [0.95, 0.72, 0.52];
          return {
            hs: { x: hs.x, y: hs.y + trailFlutter * 1.5 },
            vs: { x: vs.x + trailFlutter * 1.4, y: vs.y },
            opacity: opacities[idx] * edgeFade,
            scale: scales[idx],
          };
        })
        .filter(Boolean);

      setFlightPos({
        hx: hBase.x,
        hy: hBase.y + flutter * 2.3,
        hAngle: hBase.angle * 0.45 + wingTilt,
        vx: vBase.x + flutter * 2.1,
        vy: vBase.y,
        vAngle: wingTilt * 0.7,
        opacity: edgeFade,
        scale,
        trail,
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [animState, activeFileKey]);

  const strokeUrl =
    animState === 'COMPLETED'
      ? '#10b981'
      : animState === 'ERROR'
        ? '#ef4444'
        : `url(#${gradId})`;

  const dashClass =
    animState === 'CONNECTING' || animState === 'SENDING' || animState === 'RECEIVING'
      ? 'qd-dash-active'
      : animState === 'IDLE'
        ? 'qd-dash-idle'
        : '';

  const pathOpacity =
    animState === 'ERROR' ? 0.45 : animState === 'IDLE' ? 0.65 : 0.95;

  return (
    <div className="relative flex flex-col items-center justify-center py-1 sm:py-0 w-24 sm:w-28 shrink-0">
      {/* Desktop Horizontal Curved Bird-Flight Path */}
      <svg
        viewBox="0 0 120 52"
        className="hidden sm:block w-full h-12 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF6D00" />
            <stop offset="52%" stopColor="#F4511E" />
            <stop offset="100%" stopColor="#9333ea" />
          </linearGradient>
        </defs>
        {/* Soft static dotted guide */}
        <path
          d="M 4 32 C 32 8, 86 44, 116 20"
          fill="none"
          stroke={strokeUrl}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="0.1 9"
          style={{ opacity: 0.22 }}
        />
        {/* Sequentially flowing gradient dots */}
        <path
          d="M 4 32 C 32 8, 86 44, 116 20"
          fill="none"
          stroke={strokeUrl}
          strokeWidth={animState === 'COMPLETED' ? '2.5' : '2.8'}
          strokeLinecap="round"
          strokeDasharray={animState === 'COMPLETED' ? 'none' : '0.1 9'}
          className={dashClass}
          style={{ opacity: pathOpacity }}
        />

        {/* Subtle motion trail dots on horizontal path */}
        {flightPos?.trail?.map((item, idx) =>
          item.hs ? (
            <circle
              key={`ht-${idx}`}
              cx={item.hs.x}
              cy={item.hs.y}
              r={2.5 * item.scale}
              fill="#F4511E"
              opacity={item.opacity}
            />
          ) : null
        )}
      </svg>

      {/* Mobile Vertical Curved Bird-Flight Path */}
      <svg
        viewBox="0 0 56 64"
        className="sm:hidden w-14 h-16 overflow-visible"
        aria-hidden="true"
      >
        <path
          d="M 28 4 C 46 22, 10 42, 28 60"
          fill="none"
          stroke={strokeUrl}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="0.1 9"
          style={{ opacity: 0.22 }}
        />
        <path
          d="M 28 4 C 46 22, 10 42, 28 60"
          fill="none"
          stroke={strokeUrl}
          strokeWidth={animState === 'COMPLETED' ? '2.5' : '2.8'}
          strokeLinecap="round"
          strokeDasharray={animState === 'COMPLETED' ? 'none' : '0.1 9'}
          className={dashClass}
          style={{ opacity: pathOpacity }}
        />

        {/* Subtle motion trail dots on vertical path */}
        {flightPos?.trail?.map((item, idx) =>
          item.vs ? (
            <circle
              key={`vt-${idx}`}
              cx={item.vs.x}
              cy={item.vs.y}
              r={2.4 * item.scale}
              fill="#F4511E"
              opacity={item.opacity}
            />
          ) : null
        )}
      </svg>

      {/* Flying File Representation following the curved path */}
      {(animState === 'SENDING' || animState === 'RECEIVING') && flightPos && (
        <>
          <div
            className="hidden sm:flex absolute items-center gap-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-orange-200/90 dark:border-orange-800/70 px-2 py-1 shadow-[0_10px_24px_rgba(244,81,30,0.24)] max-w-[122px] pointer-events-none"
            style={{
              left: `${(flightPos.hx / 120) * 100}%`,
              top: `${(flightPos.hy / 52) * 100}%`,
              opacity: flightPos.opacity ?? 1,
              transform: `translate(-50%, -50%) scale(${flightPos.scale ?? 1}) rotate(${flightPos.hAngle.toFixed(1)}deg)`,
            }}
          >
            <FlyingFileCard file={activeFile} thumbUrl={thumbUrl} />
          </div>
          <div
            className="sm:hidden absolute flex items-center gap-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-orange-200/90 dark:border-orange-800/70 px-2 py-1 shadow-[0_10px_24px_rgba(244,81,30,0.24)] max-w-[132px] pointer-events-none"
            style={{
              left: `${(flightPos.vx / 56) * 100}%`,
              top: `${(flightPos.vy / 64) * 100}%`,
              opacity: flightPos.opacity ?? 1,
              transform: `translate(-50%, -50%) scale(${flightPos.scale ?? 1}) rotate(${flightPos.vAngle.toFixed(1)}deg)`,
            }}
          >
            <FlyingFileCard file={activeFile} thumbUrl={thumbUrl} />
          </div>
        </>
      )}

      {/* Center Status Icon when not actively flying */}
      {animState !== 'SENDING' && animState !== 'RECEIVING' && (
        <span
          className={`absolute w-7 h-7 rounded-full flex items-center justify-center border shadow-xs transition-all duration-300 ${
            animState === 'COMPLETED'
              ? 'bg-emerald-500 border-emerald-400 text-white scale-105'
              : animState === 'ERROR'
                ? 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-500'
                : animState === 'CONNECTING'
                  ? 'bg-gradient-to-r from-[#FF6D00] to-[#9333ea] border-white/40 text-white'
                  : 'bg-white dark:bg-slate-900 border-orange-200/80 dark:border-slate-700 text-[#F4511E]'
          }`}
        >
          {animState === 'COMPLETED' ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : animState === 'ERROR' ? (
            <AlertCircle className="w-3.5 h-3.5" />
          ) : (
            <>
              <ArrowRight className="hidden sm:block w-3.5 h-3.5" />
              <ArrowDown className="sm:hidden w-3.5 h-3.5" />
            </>
          )}
        </span>
      )}
    </div>
  );
}

export default function QuickDropDeviceTransfer({
  senderDevice,
  receiver,
  status,
  files = [],
  uploadProgress = 0,
  code,
}) {
  const SenderIcon = getDeviceIcon(senderDevice?.type);
  const isReceiverConnected = Boolean(receiver?.connected);
  const isReceiverDisconnected = Boolean(receiver && !receiver.connected && receiver.disconnectedAt);
  const ReceiverIcon = getDeviceIcon(receiver?.type);

  const isUploading = status === 'uploading' || status === 'preparing' || status === 'sending';
  const isDownloading = status === 'downloading';
  const isAccepted = status === 'accepted';
  const isCompleted = status === 'completed' || status === 'transfer_completed' || status === 'receiver_downloaded';
  const isReceiverDownloaded = status === 'receiver_downloaded' || (files.length > 0 && files.every((f) => f.downloaded));
  const isDeclined = status === 'declined';
  const isFailedOrEnded = status === 'expired' || status === 'cancelled' || status === 'failed';

  const animState = isFailedOrEnded || isDeclined
    ? 'ERROR'
    : isCompleted
      ? 'COMPLETED'
      : isDownloading
        ? 'RECEIVING'
        : isUploading
          ? 'SENDING'
          : isReceiverConnected || isAccepted
            ? 'CONNECTING'
            : 'IDLE';

  const [receivePulse, setReceivePulse] = useState(false);
  const prevCompletedRef = useRef(isCompleted);

  useEffect(() => {
    if (isCompleted && !prevCompletedRef.current) {
      setReceivePulse(true);
      const t = setTimeout(() => setReceivePulse(false), 950);
      prevCompletedRef.current = true;
      return () => clearTimeout(t);
    }
    if (!isCompleted) {
      prevCompletedRef.current = false;
      setReceivePulse(false);
    }
    return undefined;
  }, [isCompleted]);

  const totalFiles = files.length;
  const downloadedFiles = files.filter((f) => f.downloaded);
  const transferredCount = isCompleted ? totalFiles : downloadedFiles.length;
  const uploadingFile = files.find((f) => f.uploadStatus === 'uploading');
  const activeFile =
    uploadingFile || files.find((f) => !f.downloaded) || files[0] || null;
  const activeFlightProgress =
    uploadingFile && typeof uploadingFile.uploadProgress === 'number'
      ? uploadingFile.uploadProgress
      : uploadProgress;

  return (
    <div className="relative">
      {/* Subtle orange-purple ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-2.5 rounded-[30px] bg-gradient-to-tr from-orange-400/15 via-pink-400/10 to-purple-500/15 blur-2xl"
      />

      <div className="relative rounded-[26px] bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-orange-100/90 dark:border-slate-700/80 shadow-[0_20px_50px_rgba(244,81,30,0.1),0_8px_24px_rgba(15,23,42,0.05)] p-4 sm:p-6 space-y-4">
        {/* Top Status Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isReceiverConnected ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse motion-reduce:animate-none" />
                <span>Connected</span>
              </span>
            ) : isReceiverDisconnected ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                <WifiOff className="w-3 h-3" />
                <span>Receiver Disconnected</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#F4511E]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F4511E] animate-pulse motion-reduce:animate-none" />
                <span>
                  {isUploading
                    ? `Sending ${uploadProgress}%`
                    : isDeclined
                      ? 'Receiver Declined'
                      : isFailedOrEnded
                        ? `Session ${status}`
                        : 'Waiting for receiver'}
                </span>
              </span>
            )}
          </div>

          {code && (
            <span className="font-mono text-[11px] font-bold tracking-[0.14em] text-slate-500 dark:text-slate-400">
              CODE {String(code).replace(/(\d{3})(\d{3})/, '$1 $2')}
            </span>
          )}
        </div>

        {/* Sender -> Transfer Path -> Receiver */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
          {/* Sender Device */}
          <div className="w-full sm:flex-1 min-w-0 rounded-2xl bg-slate-50/90 dark:bg-slate-950/80 border border-orange-100/90 dark:border-slate-800 p-4 text-center shadow-xs">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-orange-50 to-orange-100/80 dark:from-orange-950/60 dark:to-orange-900/30 ring-1 ring-orange-200/70 dark:ring-orange-800/50 text-[#F4511E] flex items-center justify-center mx-auto mb-2">
              <SenderIcon className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {senderDevice?.label || 'Unknown Device'}
            </p>
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate mt-0.5">
              {senderDevice?.name ||
                (senderDevice?.label && senderDevice.label !== 'Unknown Device'
                  ? `My ${senderDevice.label}`
                  : 'My Device')}
            </p>
            <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              Sender • {totalFiles} {totalFiles === 1 ? 'file' : 'files'}
            </p>
          </div>

          {/* Center Curved Bird-Flight Transfer Path */}
          <QuickDropFlightBridge
            animState={animState}
            uploadProgress={activeFlightProgress}
            activeFile={activeFile}
          />

          {/* Receiver Device (Real connected state or honest waiting/disconnected state) */}
          {receiver ? (
            <div
              className={`w-full sm:flex-1 min-w-0 rounded-2xl p-4 text-center transition-all ${
                isCompleted
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-300/90 dark:border-emerald-700/70 shadow-[0_10px_28px_rgba(16,185,129,0.16)]'
                  : isReceiverConnected
                    ? 'bg-white dark:bg-slate-950 border border-purple-200/90 dark:border-purple-800/70 shadow-[0_10px_26px_rgba(147,51,234,0.12)]'
                    : 'bg-slate-50/70 dark:bg-slate-950/50 border border-dashed border-amber-300 dark:border-amber-800/70 opacity-85'
              }`}
            >
              <div className="relative w-11 h-11 mx-auto mb-2">
                {receivePulse && (
                  <span
                    aria-hidden="true"
                    className="qd-receive-pulse absolute inset-0 rounded-2xl bg-emerald-400/35 ring-2 ring-emerald-400/70"
                  />
                )}
                <div
                  className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-transform duration-300 ${
                    receivePulse ? 'scale-110' : 'scale-100'
                  } ${
                    isCompleted
                      ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-300'
                      : isReceiverConnected
                        ? 'bg-gradient-to-br from-purple-50 to-purple-100/80 dark:from-purple-950/60 dark:to-purple-900/30 ring-1 ring-purple-200/70 text-purple-600 dark:text-purple-400'
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600'
                  }`}
                >
                  <ReceiverIcon className="w-5 h-5" />
                </div>
                {isCompleted && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-slate-900">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {receiver.label || 'Unknown Device'}
              </p>
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate mt-0.5">
                {receiver.name ||
                  (receiver.label && receiver.label !== 'Unknown Device'
                    ? `My ${receiver.label}`
                    : 'My Device')}
              </p>
              <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                {isCompleted
                  ? isReceiverDownloaded
                    ? 'Receiver Downloaded'
                    : 'Files Received'
                  : isAccepted
                    ? 'Accepted • Ready to Send'
                    : isDeclined
                      ? 'Declined'
                      : isReceiverConnected
                        ? 'Connected'
                        : 'Disconnected'}
              </p>
            </div>
          ) : (
            <div className="w-full sm:flex-1 min-w-0 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 p-4 text-center">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-2">
                <Smartphone className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                No Device Paired
              </p>
              <p className="text-[10.5px] text-slate-400 mt-0.5">
                Scan QR or enter code
              </p>
            </div>
          )}
        </div>

        {/* Real Transfer Progress / Completion Footer */}
        {isUploading && (
          <div className="rounded-xl bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200/70 dark:border-orange-900/50 px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              <span className="truncate pr-2">
                {activeFile ? `${activeFile.name} (${formatBytes(activeFile.size)})` : 'Uploading files...'}
              </span>
              <span className="tabular-nums text-[#F4511E] shrink-0">{uploadProgress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FF6D00] via-[#F4511E] to-[#9333ea] transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {isDownloading && (
          <div className="rounded-xl bg-purple-50/70 dark:bg-purple-950/25 border border-purple-200/70 dark:border-purple-800/50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-purple-800 dark:text-purple-200 truncate">
              Receiving {activeFile?.name || 'files'}...
            </span>
            <span className="font-bold tabular-nums text-purple-700 dark:text-purple-300 shrink-0">
              {transferredCount} / {totalFiles}
            </span>
          </div>
        )}

        {isCompleted && (
          <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Files Sent Successfully</span>
            </span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {isReceiverDownloaded ? 'Receiver Downloaded • ' : ''}
              {totalFiles} {totalFiles === 1 ? 'file' : 'files'}
            </span>
          </div>
        )}

        {isDeclined && (
          <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#F4511E]" />
            <span>Receiver declined the transfer request. Your selected files are still ready.</span>
          </div>
        )}

        {isFailedOrEnded && (
          <div className="rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-red-600 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Transfer {status}. Create a new session to send files again.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
