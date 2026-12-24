import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Video,
  FilePlus2,
  Play,
  Square,
  Download,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { setPendingQuickDropFiles } from '../services/quickdrop';
import { auth } from '../config/firebase';
import DownloadAuthModal, { useDownloadGate } from './DownloadAuthModal';
import ProcessingProgressCard from './ProcessingProgressCard';
import TargetSizeControl, { computeTargetBytes } from './TargetSizeControl';
import QuotaStatusBar from './QuotaStatusBar';
import { saveOperationWithCloudFile } from '../services/firestoreHistory';
import { formatBytes } from '../utils/compressFile';
import {
  cancelVideoCompression,
  checkVideoCapabilities,
  compressVideoLocally,
} from '../services/videoCompressor';

function formatDuration(ms) {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function VideoCompressorSection() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const previewUrlRef = useRef(null);
  const resultUrlRef = useRef(null);

  const [videoFile, setVideoFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const [preset, setPreset] = useState('balanced');
  const [resolution, setResolution] = useState('original');
  const [outputFormat, setOutputFormat] = useState('mp4');
  const [crf, setCrf] = useState(28);
  const [audioBitrate, setAudioBitrate] = useState('128k');
  const [fps, setFps] = useState('original');
  const [targetSizeValue, setTargetSizeValue] = useState('');
  const [targetSizeUnit, setTargetSizeUnit] = useState('MB');
  const [videoDurationSec, setVideoDurationSec] = useState(null);

  const [processing, setProcessing] = useState(false);
  const [statusInfo, setStatusInfo] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const {
    pendingDownload,
    authModalOpen,
    requestDownload,
    resumePendingDownload,
    closeAuthModal,
  } = useDownloadGate(user, setError);

  // Revoke object URLs on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const selectVideo = (file) => {
    if (!file) return;
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }

    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setVideoFile(file);
    setPreviewUrl(url);
    setResult(null);
    setError('');
    setStatusInfo(null);
  };

  const clearVideo = () => {
    if (processing) cancelVideoCompression();
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setVideoFile(null);
    setPreviewUrl(null);
    setResult(null);
    setError('');
    setProcessing(false);
    setStatusInfo(null);
  };

  const runCompression = async (overrideOpts = null) => {
    if (!videoFile || processing) return;
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }

    const opts = overrideOpts || {
      preset,
      resolution,
      outputFormat,
      crf,
      audioBitrate,
      fps,
      targetBytes: computeTargetBytes(targetSizeValue, targetSizeUnit),
      durationSeconds: videoDurationSec,
    };

    setProcessing(true);
    setResult(null);
    setError('');
    setStatusInfo({
      phase: 'initializing',
      message: 'Preparing local video compression...',
      progress: null,
      elapsedMs: 0,
    });

    try {
      const res = await compressVideoLocally(videoFile, opts, (info) => {
        setStatusInfo(info);
      });
      resultUrlRef.current = res.downloadUrl;
      setResult(res);
      setProcessing(false);
      setStatusInfo(null);

      if (user?.uid && res.blob) {
        saveOperationWithCloudFile(user.uid, {
          ...res,
          operationType: 'compression',
          finalSize: res.finalSize,
          percentage: res.compressionPercentage,
        }).then((cloudRes) => {
          setResult((prev) =>
            prev
              ? {
                  ...prev,
                  cloudStatus: cloudRes.ok ? 'saved' : 'failed',
                  cloudError: cloudRes.ok ? '' : cloudRes.error,
                }
              : prev
          );
        });
      }
    } catch (err) {
      setError(err.message || 'Video compression failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleCancel = () => {
    cancelVideoCompression();
    setProcessing(false);
    setStatusInfo(null);
    setError('Compression cancelled. Your original video is still ready.');
  };

  const handleRetrySafer = () => {
    setPreset('high');
    setResolution('480p');
    setOutputFormat('mp4');
    runCompression({
      preset: 'high',
      resolution: '480p',
      outputFormat: 'mp4',
      crf: 34,
      audioBitrate: '96k',
      fps: '30',
    });
  };

  const caps = videoFile ? checkVideoCapabilities(videoFile.size) : null;

  return (
    <section className="relative z-20 w-full max-w-[780px] mx-auto px-4 sm:px-6">
      <div className="bg-[#e8f1fc] dark:bg-slate-900/90 border border-[#d6e5f8] dark:border-slate-700 rounded-[18px] p-3 sm:p-3.5 shadow-[0_8px_30px_rgba(37,99,235,0.06)]">
        {/* Privacy Badge Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-0.5">
          <span className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11.5px] font-semibold px-3 py-1.5 rounded-full border border-slate-200/90 dark:border-slate-700 shadow-xs">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>100% Local In-Browser FFmpeg.wasm</span>
          </span>
          {videoFile && (
            <button
              type="button"
              onClick={clearVideo}
              className="text-xs font-semibold text-slate-500 hover:text-red-500 px-2 py-1"
            >
              Remove Video
            </button>
          )}
        </div>

        <div className="bg-white dark:bg-slate-950 rounded-[12px] border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-3 sm:p-4 space-y-4">
          <QuotaStatusBar
            compact
            uploadedCount={videoFile ? 1 : 0}
            succeededCount={result ? 1 : null}
            failedCount={error && !result ? 1 : null}
          />
          {!videoFile ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer?.files?.[0]) selectVideo(e.dataTransfer.files[0]);
              }}
              className={`rounded-[9px] border-[1.5px] border-dashed py-10 px-4 text-center transition-colors ${
                isDragging
                  ? 'border-[#f24e1e] bg-orange-50/40'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <Video className="w-11 h-11 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h2 className="text-[15.5px] font-bold text-slate-800 dark:text-slate-100">
                Drag and drop your video to compress
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Supports MP4, MOV, WebM • Processed locally on your device
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#f8572a] to-[#ea4315] text-white text-[13px] font-semibold px-4 py-2.5 shadow-sm"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Select Video</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.webm,.mkv,.avi"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) selectVideo(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </div>
          ) : (
            <>
              {/* Video Preview & Original File Info */}
              <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-4 items-start">
                <div className="rounded-xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800">
                  <video
                    src={previewUrl}
                    controls
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setVideoDurationSec(d);
                    }}
                    className="w-full h-[145px] object-contain"
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        {videoFile.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Original size: <strong>{formatBytes(videoFile.size)}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={clearVideo}
                      aria-label="Remove video"
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Large File Warning */}
                  {caps?.shouldWarnLarge && (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2 text-[11.5px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Large video ({caps.sizeMb.toFixed(0)} MB) may require significant browser
                        memory. Recommended: <strong>720p</strong> or <strong>480p</strong> with{' '}
                        <strong>Balanced</strong> or <strong>High</strong> compression.
                      </span>
                    </div>
                  )}

                  {/* Preset, Resolution & Output Format */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Compression Preset
                      </label>
                      <select
                        value={preset}
                        disabled={processing}
                        onChange={(e) => setPreset(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <option value="low">Low (Best Quality)</option>
                        <option value="balanced">Balanced (Recommended)</option>
                        <option value="high">High (Smallest Size)</option>
                        <option value="custom">Custom</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Resolution
                      </label>
                      <select
                        value={resolution}
                        disabled={processing}
                        onChange={(e) => setResolution(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <option value="original">Original</option>
                        <option value="1080p">1080p (Full HD)</option>
                        <option value="720p">720p (HD)</option>
                        <option value="480p">480p (Compact)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Output Format
                      </label>
                      <select
                        value={outputFormat}
                        disabled={processing}
                        onChange={(e) => setOutputFormat(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <option value="mp4">MP4 (H.264 / AAC)</option>
                        <option value="webm">WebM (VP8 / Vorbis)</option>
                      </select>
                    </div>
                  </div>

                  {/* Custom Settings Row */}
                  {preset === 'custom' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 dark:bg-slate-900 rounded-xl p-2.5 border border-slate-200/70 dark:border-slate-800">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Quality CRF ({crf})
                        </label>
                        <input
                          type="range"
                          min="18"
                          max="40"
                          value={crf}
                          disabled={processing}
                          onChange={(e) => setCrf(Number(e.target.value))}
                          className="w-full accent-[#f24e1e]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Audio Bitrate
                        </label>
                        <select
                          value={audioBitrate}
                          disabled={processing}
                          onChange={(e) => setAudioBitrate(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                        >
                          <option value="192k">192 kbps</option>
                          <option value="128k">128 kbps</option>
                          <option value="96k">96 kbps</option>
                          <option value="64k">64 kbps</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Frame Rate
                        </label>
                        <select
                          value={fps}
                          disabled={processing}
                          onChange={(e) => setFps(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                        >
                          <option value="original">Original FPS</option>
                          <option value="60">60 FPS</option>
                          <option value="30">30 FPS</option>
                          <option value="24">24 FPS</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Target File Size (Optional) */}
                  <TargetSizeControl
                    targetValue={targetSizeValue}
                    targetUnit={targetSizeUnit}
                    onChangeValue={setTargetSizeValue}
                    onChangeUnit={setTargetSizeUnit}
                    originalSize={videoFile?.size || 0}
                    disabled={processing}
                  />

                  {/* Start / Cancel Action Row */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {!processing ? (
                      <button
                        type="button"
                        onClick={() => runCompression()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#f8572a] to-[#ea4315] text-white text-xs font-semibold px-4 py-2 shadow-sm"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Start Compression</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCancel}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold px-4 py-2"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Real-Time Progress Display */}
              {processing && statusInfo && (
                <ProcessingProgressCard
                  isProcessing={processing}
                  isCompleted={false}
                  operationType="compress"
                  progress={statusInfo.progress != null ? statusInfo.progress : null}
                  stage={
                    statusInfo.phase === 'loading'
                      ? 'Preparing File'
                      : statusInfo.phase === 'writing'
                        ? 'Reading File'
                        : statusInfo.phase === 'reading'
                          ? 'Finalizing'
                          : 'Optimizing'
                  }
                  currentFileName={videoFile?.name || ''}
                  onCancel={handleCancel}
                />
              )}

              {/* Error & Retry with Safer Settings */}
              {error && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={handleRetrySafer}
                    className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-red-200 text-red-700 font-semibold px-3 py-1.5 rounded-lg"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry (480p / High)</span>
                  </button>
                </div>
              )}

              {/* Compression Results */}
              {result && (
                <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Video Compression Complete</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {result.blob && (
                        <button
                          type="button"
                          onClick={() => {
                            const f = new File([result.blob], result.processedName || 'video.mp4', {
                              type: result.blob.type || 'video/mp4',
                            });
                            setPendingQuickDropFiles([f]);
                            navigate('/quickdrop');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 dark:border-orange-800/60 bg-orange-50 dark:bg-orange-950/30 text-[#F4511E] text-xs font-semibold px-3.5 py-2 hover:bg-orange-100/80 transition-colors cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send with QuickDrop</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => requestDownload(result.downloadUrl, result.processedName)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#f8572a] to-[#ea4315] text-white text-xs font-semibold px-4 py-2 shadow-sm cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Compressed Video</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs bg-white dark:bg-slate-900 rounded-lg p-3 border border-emerald-200/60 dark:border-slate-800">
                    <div>
                      <p className="text-[10.5px] text-slate-400">Original</p>
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        {formatBytes(result.originalSize)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-slate-400">Compressed</p>
                      <p className="font-bold text-emerald-600">{formatBytes(result.finalSize)}</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-slate-400">Space Saved</p>
                      <p className="font-bold text-emerald-600">
                        {formatBytes(result.spaceSaved)} ({result.compressionPercentage}%)
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-slate-400">Duration</p>
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        {formatDuration(result.durationMs)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-slate-400">Format</p>
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        {result.outputFormat}
                      </p>
                    </div>
                  </div>

                  <video
                    src={result.downloadUrl}
                    controls
                    className="w-full max-h-[200px] rounded-lg bg-black"
                  />
                </div>
              )}
            </>
          )}
        </div>

        <p className="mt-2.5 text-center text-[11px] text-slate-500/85 dark:text-slate-400">
          Videos are compressed locally in your browser using FFmpeg.wasm and never leave your
          device.
        </p>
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
              finalSize: result.finalSize,
              percentage: result.compressionPercentage,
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
              })
              .catch((err) => {
                setResult((prev) =>
                  prev
                    ? {
                        ...prev,
                        cloudStatus: 'failed',
                        cloudError: err?.message || 'Cloud save failed.',
                      }
                    : prev
                );
              });
          }
        }}
      />
    </section>
  );
}
