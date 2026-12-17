import React from 'react';
import { AlertTriangle, CheckCircle2, FileText, Loader2, Sparkles, Square } from 'lucide-react';
import { formatBytes } from '../utils/compressFile';

const STAGES = ['Preparing File', 'Reading File', 'Processing', 'Optimizing', 'Finalizing', 'Completed'];

export default function ProcessingProgressCard({
  status = null, // 'idle' | 'preparing' | 'processing' | 'finalizing' | 'completed' | 'cancelled' | 'error'
  isProcessing = false,
  isCompleted = false,
  operationType = 'compress',
  progress = null,
  stage = 'Processing',
  currentFileName = '',
  batchInfo = null,
  fileStatuses = [],
  summary = null,
  onCancel = null,
}) {
  const resolvedCompleted = status ? status === 'completed' : isCompleted;
  const resolvedProcessing = status
    ? status === 'preparing' || status === 'processing' || status === 'finalizing'
    : isProcessing && !resolvedCompleted;

  if (!resolvedProcessing && !resolvedCompleted) return null;

  const isIndeterminate = resolvedProcessing && (progress === null || progress === undefined);
  const clampedPct = resolvedCompleted
    ? 100
    : typeof progress === 'number'
      ? Math.max(0, Math.min(100, Math.round(progress)))
      : null;

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    clampedPct !== null ? circumference - (clampedPct / 100) * circumference : circumference * 0.72;

  const targetMissed = Boolean(resolvedCompleted && summary?.hasTarget && !summary?.targetAchieved);

  const titleText = resolvedCompleted
    ? targetMissed
      ? 'Target Not Achieved — Closest Result Saved'
      : operationType === 'convert'
        ? 'Conversion Completed Successfully'
        : 'Compression Completed Successfully'
    : operationType === 'convert'
      ? 'Converting Your File...'
      : 'Compressing Your File...';

  const currentStageIndex = Math.max(0, STAGES.indexOf(resolvedCompleted ? 'Completed' : stage));

  return (
    <div
      className="rounded-2xl bg-[#f8fafd] dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 p-4 sm:p-5 shadow-[8px_8px_22px_rgba(15,23,42,0.06),-6px_-6px_16px_rgba(255,255,255,0.9)] dark:shadow-none transition-all duration-300"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
        {/* Circular Progress Indicator */}
        <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
          <svg
            className={`w-20 h-20 -rotate-90 ${isIndeterminate ? 'animate-spin-slow' : ''}`}
            viewBox="0 0 80 80"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="compressorProgressGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FF6D00" />
                <stop offset="55%" stopColor="#F4511E" />
                <stop offset="100%" stopColor="#9333EA" />
              </linearGradient>
              <linearGradient id="compressorSuccessGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
            </defs>
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="6"
              className="text-slate-200/90 dark:text-slate-800"
            />
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke={resolvedCompleted ? 'url(#compressorSuccessGrad)' : 'url(#compressorProgressGrad)'}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-300 ease-out"
            />
          </svg>

          <div className="absolute inset-0 flex items-center justify-center">
            {resolvedCompleted ? (
              targetMissed ? (
                <div className="w-11 h-11 rounded-full bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center text-amber-600 animate-scale-in">
                  <AlertTriangle className="w-6 h-6" />
                </div>
              ) : (
                <div className="w-11 h-11 rounded-full bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 animate-scale-in">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
              )
            ) : clampedPct !== null ? (
              <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
                {clampedPct}%
              </span>
            ) : (
              <Loader2 className="w-6 h-6 text-[#F4511E] animate-spin" />
            )}
          </div>
        </div>

        {/* Details & Gradient Bar */}
        <div className="flex-1 w-full min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {!resolvedCompleted && (
                  <Sparkles className="w-4 h-4 text-[#F4511E] shrink-0 animate-pulse" />
                )}
                <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white truncate">
                  {titleText}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span
                  className={`font-semibold ${
                    resolvedCompleted ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#F4511E]'
                  }`}
                >
                  {resolvedCompleted ? 'Completed' : stage}
                </span>
                {currentFileName && (
                  <>
                    <span>•</span>
                    <span className="truncate max-w-[200px] sm:max-w-[280px] font-medium text-slate-700 dark:text-slate-200">
                      {currentFileName}
                    </span>
                  </>
                )}
                {batchInfo && batchInfo.total > 1 && (
                  <>
                    <span>•</span>
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      File {Math.min(batchInfo.current, batchInfo.total)} of {batchInfo.total}
                    </span>
                  </>
                )}
              </div>
            </div>

            {resolvedProcessing && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-1.5 shadow-2xs transition-colors shrink-0 cursor-pointer"
              >
                <Square className="w-3 h-3 text-red-500" />
                <span>Cancel</span>
              </button>
            )}
          </div>

          {/* Smooth Gradient Progress Track */}
          <div className="w-full h-3 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden shadow-[inset_2px_2px_5px_rgba(15,23,42,0.08)] relative">
            {isIndeterminate ? (
              <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#FF6D00] via-[#F4511E] to-[#9333EA] animate-indeterminate-bar" />
            ) : (
              <div
                className={`h-full rounded-full transition-[width] duration-300 ease-out relative overflow-hidden ${
                  resolvedCompleted
                    ? 'bg-gradient-to-r from-emerald-500 to-emerald-600'
                    : 'bg-gradient-to-r from-[#FF6D00] via-[#F4511E] to-[#9333EA]'
                }`}
                style={{ width: `${clampedPct ?? 0}%` }}
              >
                {!resolvedCompleted && (
                  <span className="progress-shimmer absolute inset-0 pointer-events-none" />
                )}
              </div>
            )}
          </div>

          {/* Stage Breadcrumb Dots */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {STAGES.map((label, idx) => {
              const active = idx === currentStageIndex;
              const passed = idx < currentStageIndex || resolvedCompleted;
              return (
                <span
                  key={label}
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full transition-colors ${
                    active
                      ? resolvedCompleted
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-orange-100 text-[#F4511E] dark:bg-orange-950/50'
                      : passed
                        ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {label}
                </span>
              );
            })}
          </div>

          {/* Batch Completion Summary */}
          {resolvedCompleted && summary && (
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Original: <strong className="text-slate-800 dark:text-slate-100">{formatBytes(summary.totalOriginalSize)}</strong>
              </span>
              <span className="text-slate-400">→</span>
              <span className="text-slate-500 dark:text-slate-400">
                Processed: <strong className="text-emerald-600">{formatBytes(summary.totalFinalSize)}</strong>
              </span>
              {summary.percentage > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold text-[11px]">
                  Saved {formatBytes(summary.spaceSaved)} (-{summary.percentage}%)
                </span>
              )}
              {summary.hasTarget && summary.requestedTargetBytes && (
                <span
                  className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                    summary.targetAchieved
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {summary.targetAchieved
                    ? `Target Achieved (${formatBytes(summary.requestedTargetBytes)})`
                    : `Target Not Achieved (Requested ${formatBytes(summary.requestedTargetBytes)})`}
                </span>
              )}
            </div>
          )}

          {/* Individual File Progress for Multi-File Batches */}
          {fileStatuses.length > 1 && resolvedProcessing && (
            <ul className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5 max-h-[120px] overflow-y-auto pr-1">
              {fileStatuses.map((item, idx) => (
                <li
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileText className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate text-slate-700 dark:text-slate-200">{item.name}</span>
                    {item.targetBytes ? (
                      <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-orange-100/80 dark:bg-orange-950/40 text-[#F4511E]">
                        Target {formatBytes(item.targetBytes)}
                      </span>
                    ) : null}
                  </div>
                  <span
                    className={`shrink-0 font-semibold ${
                      item.status === 'done'
                        ? 'text-emerald-600'
                        : item.status === 'error'
                          ? 'text-red-500'
                          : item.status === 'processing'
                            ? 'text-[#F4511E]'
                            : 'text-slate-400'
                    }`}
                  >
                    {item.status === 'done'
                      ? 'Completed'
                      : item.status === 'error'
                        ? 'Failed'
                        : item.status === 'processing'
                          ? typeof item.progress === 'number'
                            ? `${item.progress}%`
                            : 'Processing...'
                          : 'Queued'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
