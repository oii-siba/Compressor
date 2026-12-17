import React from 'react';
import { Target, X } from 'lucide-react';
import { formatBytes } from '../utils/compressFile';

const PRESETS = [
  { label: '500 KB', value: '500', unit: 'KB', bytes: 500 * 1024 },
  { label: '1 MB', value: '1', unit: 'MB', bytes: 1024 * 1024 },
  { label: '2 MB', value: '2', unit: 'MB', bytes: 2 * 1024 * 1024 },
  { label: '4 MB', value: '4', unit: 'MB', bytes: 4 * 1024 * 1024 },
  { label: '5 MB', value: '5', unit: 'MB', bytes: 5 * 1024 * 1024 },
];

export function computeTargetBytes(targetValue, targetUnit) {
  const num = parseFloat(targetValue);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * (targetUnit === 'MB' ? 1024 * 1024 : 1024));
}

export default function TargetSizeControl({
  targetValue,
  targetUnit,
  onChangeValue,
  onChangeUnit,
  originalSize = 0,
  disabled = false,
  title = 'Target File Size (Optional)',
  subtitle = 'Auto-adjusts quality & encoding to get as close as possible',
  compact = false,
}) {
  const targetBytes = computeTargetBytes(targetValue, targetUnit);
  const estimatedPct =
    targetBytes && originalSize > 0
      ? Math.max(0, Math.round(((originalSize - targetBytes) / originalSize) * 100))
      : null;

  return (
    <div
      className={`rounded-xl border border-slate-200/80 dark:border-slate-800 ${
        compact
          ? 'bg-white/90 dark:bg-slate-950/70 p-2.5 space-y-2'
          : 'bg-slate-50/70 dark:bg-slate-900/70 p-3 space-y-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`${
              compact ? 'w-5 h-5' : 'w-6 h-6'
            } rounded-lg bg-gradient-to-br from-[#FF6D00] to-[#9333EA] text-white flex items-center justify-center shrink-0`}
          >
            <Target className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          </span>
          <div className="min-w-0">
            <p className={`${compact ? 'text-[11.5px]' : 'text-xs'} font-bold text-slate-800 dark:text-slate-100 truncate`}>
              {title}
            </p>
            {!compact && (
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {targetBytes && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChangeValue('')}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-500 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Clear Target</span>
          </button>
        )}
      </div>

      {/* Input + Unit + Presets */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min="1"
            step="any"
            value={targetValue}
            disabled={disabled}
            onChange={(e) => onChangeValue(e.target.value)}
            placeholder="e.g. 2"
            aria-label="Target file size"
            className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#F4511E] disabled:opacity-60"
          />
          <select
            value={targetUnit}
            disabled={disabled}
            onChange={(e) => onChangeUnit(e.target.value)}
            aria-label="Target size unit"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#F4511E] disabled:opacity-60"
          >
            <option value="KB">KB</option>
            <option value="MB">MB</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((preset) => {
            const active =
              targetValue === preset.value && targetUnit === preset.unit;
            return (
              <button
                key={preset.label}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onChangeValue(preset.value);
                  onChangeUnit(preset.unit);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer disabled:opacity-60 ${
                  active
                    ? 'bg-gradient-to-r from-[#FF6D00] to-[#F4511E] border-[#F4511E] text-white shadow-2xs'
                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#F4511E]/60'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Original / Target / Estimated Reduction Summary */}
      {(originalSize > 0 || targetBytes) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
          {originalSize > 0 && (
            <span>
              Original: <strong>{formatBytes(originalSize)}</strong>
            </span>
          )}
          {targetBytes && (
            <span>
              Target: <strong className="text-[#F4511E]">{formatBytes(targetBytes)}</strong>
            </span>
          )}
          {estimatedPct !== null && targetBytes < originalSize && (
            <span className="px-2 py-0.5 rounded-full bg-orange-100/80 dark:bg-orange-950/40 text-[#F4511E] font-semibold">
              ~{estimatedPct}% estimated reduction
            </span>
          )}
          {targetBytes && originalSize > 0 && targetBytes >= originalSize && (
            <span className="text-amber-700 dark:text-amber-300 font-medium">
              Target is larger than original file; standard optimization will apply.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
