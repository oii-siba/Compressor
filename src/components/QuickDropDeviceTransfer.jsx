import React from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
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
  const isActiveTransfer = isUploading || isDownloading;
  const isAccepted = status === 'accepted';
  const isCompleted = status === 'completed' || status === 'transfer_completed' || status === 'receiver_downloaded';
  const isReceiverDownloaded = status === 'receiver_downloaded' || (files.length > 0 && files.every((f) => f.downloaded));
  const isDeclined = status === 'declined';
  const isFailedOrEnded = status === 'expired' || status === 'cancelled' || status === 'failed';

  const totalFiles = files.length;
  const downloadedFiles = files.filter((f) => f.downloaded);
  const transferredCount = isCompleted ? totalFiles : downloadedFiles.length;
  const activeFile =
    files.find((f) => !f.downloaded) || files[0] || null;
  const ActiveFileIcon = getFileIcon(activeFile?.name, activeFile?.mimeType);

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
              {senderDevice?.label || 'This Device'}
            </p>
            <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              Sender • {totalFiles} {totalFiles === 1 ? 'file' : 'files'}
            </p>
          </div>

          {/* Center Animated Transfer Path */}
          <div className="relative flex flex-col items-center justify-center py-1 sm:py-0 sm:w-28 shrink-0">
            {/* Connection line */}
            <div
              className={`hidden sm:block w-full h-[2px] rounded-full transition-colors ${
                isCompleted
                  ? 'bg-emerald-400/80'
                  : isReceiverConnected || isActiveTransfer
                    ? 'bg-gradient-to-r from-[#FF6D00] via-[#F4511E] to-[#9333ea]'
                    : 'border-t-2 border-dashed border-slate-300 dark:border-slate-700 bg-transparent'
              }`}
            />
            <div
              className={`sm:hidden h-8 w-[2px] rounded-full transition-colors ${
                isCompleted
                  ? 'bg-emerald-400/80'
                  : isReceiverConnected || isActiveTransfer
                    ? 'bg-gradient-to-b from-[#FF6D00] via-[#F4511E] to-[#9333ea]'
                    : 'border-l-2 border-dashed border-slate-300 dark:border-slate-700 bg-transparent'
              }`}
            />

            {/* Flying File Card during real active transfer */}
            {isActiveTransfer && activeFile && (
              <>
                <div className="hidden sm:flex qd-fly-horizontal absolute items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-orange-200 dark:border-orange-800/70 px-2.5 py-1.5 shadow-[0_8px_20px_rgba(244,81,30,0.22)] max-w-[130px] pointer-events-none">
                  <ActiveFileIcon className="w-3.5 h-3.5 text-[#F4511E] shrink-0" />
                  <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {activeFile.name}
                  </span>
                </div>
                <div className="sm:hidden qd-fly-vertical absolute flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-orange-200 dark:border-orange-800/70 px-2.5 py-1 shadow-[0_8px_20px_rgba(244,81,30,0.22)] max-w-[150px] pointer-events-none">
                  <ActiveFileIcon className="w-3.5 h-3.5 text-[#F4511E] shrink-0" />
                  <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {activeFile.name}
                  </span>
                </div>
              </>
            )}

            {/* Center Arrow / Check Icon when idle/connected/completed */}
            {!isActiveTransfer && (
              <span
                className={`absolute w-7 h-7 rounded-full flex items-center justify-center border shadow-xs ${
                  isCompleted
                    ? 'bg-emerald-500 border-emerald-400 text-white'
                    : isReceiverConnected
                      ? 'bg-gradient-to-r from-[#FF6D00] to-[#9333ea] border-white/40 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <>
                    <ArrowRight className="hidden sm:block w-3.5 h-3.5" />
                    <ArrowDown className="sm:hidden w-3.5 h-3.5" />
                  </>
                )}
              </span>
            )}
          </div>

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
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center mx-auto mb-2 ${
                  isCompleted
                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-300'
                    : isReceiverConnected
                      ? 'bg-gradient-to-br from-purple-50 to-purple-100/80 dark:from-purple-950/60 dark:to-purple-900/30 ring-1 ring-purple-200/70 text-purple-600 dark:text-purple-400'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600'
                }`}
              >
                <ReceiverIcon className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {receiver.label || 'Connected Device'}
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
