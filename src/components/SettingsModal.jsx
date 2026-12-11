import React, { useState } from 'react';
import { Settings, Sliders, Shield, X, CheckCircle2, Sun, Moon, RotateCcw } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

export default function SettingsModal() {
  const { settings, setSettings, resetSettings, showSettings, setShowSettings } = useSettings();
  const [activeTab, setActiveTab] = useState('compression');

  if (!showSettings) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => setShowSettings(false)}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#f24e1e]" />
            <h3 className="text-[15px] font-bold text-slate-800 dark:text-slate-100">
              compressor Settings
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowSettings(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex gap-1 px-6 pt-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          {[
            { id: 'compression', label: 'Compression', icon: Sliders },
            { id: 'general', label: 'General', icon: Settings },
            { id: 'privacy', label: 'Privacy', icon: Shield },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-semibold rounded-t-lg border-b-2 transition-colors ${
                  active
                    ? 'border-[#f24e1e] text-[#f24e1e] bg-white dark:bg-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
          {activeTab === 'compression' && (
            <>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Compression Level
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'low', label: 'Low (Light)' },
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'high', label: 'High (Max)' },
                  ].map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({ ...prev, compressionLevel: lvl.id }))
                      }
                      className={`py-2 px-3 rounded-xl text-[12.5px] font-semibold border transition-all ${
                        settings.compressionLevel === lvl.id
                          ? 'border-[#f24e1e] bg-orange-50 dark:bg-orange-950/40 text-[#f24e1e]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[13px] mb-1.5">
                  <label
                    htmlFor="settings-quality"
                    className="font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Output Quality
                  </label>
                  <span className="font-bold text-[#f24e1e]">{settings.quality}%</span>
                </div>
                <input
                  id="settings-quality"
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
                <div className="flex justify-between text-[11px] text-slate-400 mt-0.5">
                  <span>Smallest size</span>
                  <span>Recommended</span>
                  <span>Highest fidelity</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Maximum File Size
                  </label>
                  <select
                    value={settings.maxFileSizeMb}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        maxFileSizeMb: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-[13px] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#f24e1e]"
                  >
                    <option value={5}>5 MB per file</option>
                    <option value={10}>10 MB per file</option>
                    <option value={25}>25 MB per file</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Max Image Width
                  </label>
                  <select
                    value={settings.maxWidth || ''}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        maxWidth: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-[13px] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#f24e1e]"
                  >
                    <option value="">Keep original</option>
                    <option value="1920">1920px (Full HD)</option>
                    <option value="1280">1280px (HD)</option>
                    <option value="800">800px (Web)</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/60">
                <div>
                  <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                    Preserve Metadata
                  </p>
                  <p className="text-[11.5px] text-slate-400">
                    Keep EXIF, camera, and PDF document metadata
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.preserveMetadata}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, preserveMetadata: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#f24e1e]"
                />
              </label>
            </>
          )}

          {activeTab === 'general' && (
            <>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Appearance Mode
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'light', label: 'Light Mode', icon: Sun },
                    { id: 'dark', label: 'Dark Mode', icon: Moon },
                  ].map((mode) => {
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setSettings((prev) => ({ ...prev, theme: mode.id }))}
                        className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-[13px] font-semibold border transition-all ${
                          settings.theme === mode.id
                            ? 'border-[#f24e1e] bg-orange-50 dark:bg-orange-950/40 text-[#f24e1e]'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Default Output Format
                </label>
                <select
                  value={settings.defaultOutputFormat}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, defaultOutputFormat: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-[13px] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#f24e1e]"
                >
                  <option value="original">Keep original format</option>
                  <option value="webp">WebP (Smallest web images)</option>
                  <option value="jpeg">JPEG</option>
                  <option value="png">PNG</option>
                </select>
              </div>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/60">
                <div>
                  <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                    Auto-download processed files
                  </p>
                  <p className="text-[11.5px] text-slate-400">
                    Automatically trigger browser download when processing finishes
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoDownload}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, autoDownload: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#f24e1e]"
                />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/60">
                <div>
                  <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                    UI Click Sound Effects
                  </p>
                  <p className="text-[11.5px] text-slate-400">
                    Play a subtle tap sound on interactive clicks
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.soundEnabled !== false}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, soundEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#f24e1e]"
                />
              </label>
            </>
          )}

          {activeTab === 'privacy' && (
            <>
              <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/60">
                <div>
                  <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                    Automatic file deletion after download
                  </p>
                  <p className="text-[11.5px] text-slate-400">
                    Immediately remove processed files from server storage once downloaded
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoDelete}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, autoDelete: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#f24e1e]"
                />
              </label>

              <div className="rounded-xl bg-blue-50/80 dark:bg-slate-800 border border-blue-100 dark:border-slate-700 p-4 text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">
                  Temporary File Retention Policy
                </p>
                Uploaded source files are deleted immediately after processing completes. Processed
                output files are automatically purged from temporary storage after{' '}
                <strong>2 hours</strong> (or immediately upon download if automatic deletion is
                enabled).
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={resetSettings}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset defaults</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#f8572a] to-[#ea4315] text-white text-[13px] font-semibold px-4 py-2 shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
