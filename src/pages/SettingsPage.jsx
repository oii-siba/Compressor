import React, { useEffect, useRef, useState } from 'react';
import {
  Settings,
  User,
  Shield,
  Sliders,
  FileOutput,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
  RotateCcw,
  Download,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { usePwa } from '../context/PwaContext';
import { fetchUserProfile } from '../services/firestoreHistory';

export default function SettingsPage() {
  const { user, updateProfile } = useAuth();
  const { settings, setSettings, resetSettings } = useSettings();
  const pwa = usePwa();

  const [name, setName] = useState(user?.name || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountMsg, setAccountMsg] = useState('');
  const [accountErr, setAccountErr] = useState('');
  const [toastState, setToastState] = useState('hidden'); // 'hidden' | 'visible' | 'fading'

  const isMountedRef = useRef(true);
  const savingInFlightRef = useRef(false);
  const toastTimerRef = useRef(null);
  const toastFadeTimerRef = useRef(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (toastFadeTimerRef.current) clearTimeout(toastFadeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (user?.name) setName(user.name);
  }, [user?.name]);

  // Ensure latest saved settings are loaded from Firestore when revisiting Settings
  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    fetchUserProfile(user.uid)
      .then((profile) => {
        if (!active || !profile) return;
        if (profile.name) setName(profile.name);
        if (profile.preferences) {
          setSettings((prev) => ({ ...prev, ...profile.preferences }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.uid, setSettings]);

  const showSuccessToast = () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (toastFadeTimerRef.current) clearTimeout(toastFadeTimerRef.current);
    setToastState('visible');
    toastTimerRef.current = setTimeout(() => {
      if (!isMountedRef.current) return;
      setToastState('fading');
      toastFadeTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setToastState('hidden');
      }, 300);
    }, 3500);
  };

  const handleSaveProfileAndSecurity = async (e) => {
    e?.preventDefault?.();
    if (savingInFlightRef.current || savingAccount) return;

    setAccountMsg('');
    setAccountErr('');

    if (name.trim().length < 2) {
      setAccountErr('Full name must be at least 2 characters.');
      return;
    }
    if (newPassword && newPassword.length < 6) {
      setAccountErr('New password must be at least 6 characters.');
      return;
    }
    if (newPassword && newPassword !== confirmPassword) {
      setAccountErr('New passwords do not match.');
      return;
    }

    savingInFlightRef.current = true;
    setSavingAccount(true);
    try {
      await updateProfile({
        name: name.trim(),
        ...(newPassword ? { newPassword } : {}),
        preferences: { ...settings },
      });
      if (!isMountedRef.current) return;
      setNewPassword('');
      setConfirmPassword('');
      setAccountMsg('Settings Saved Successfully');
      showSuccessToast();
    } catch (err) {
      if (!isMountedRef.current) return;
      setAccountErr(err?.message || 'Could not update settings. Please try again.');
    } finally {
      savingInFlightRef.current = false;
      if (isMountedRef.current) {
        setSavingAccount(false);
      }
    }
  };

  return (
    <PageShell>
      <div className="max-w-[920px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif font-bold text-3xl text-slate-900 dark:text-white">
              Settings
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Manage your account, profile, security, compression defaults, and privacy preferences.
            </p>
          </div>
          <button
            type="button"
            onClick={resetSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Processing Defaults</span>
          </button>
        </div>

        <form onSubmit={handleSaveProfileAndSecurity} className="space-y-5">
          {accountMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{accountMsg}</span>
            </div>
          )}
          {accountErr && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Failed to Save Settings</p>
                  <p className="mt-0.5 text-red-600 dark:text-red-300/90">{accountErr}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSaveProfileAndSecurity()}
                disabled={savingAccount}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-red-950/60 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-200 hover:bg-red-50 disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Profile Information & Security */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <User className="w-4 h-4 text-[#f24e1e]" />
                <span>Profile Information</span>
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#f24e1e]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={user?.email || ''}
                  disabled
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-500 cursor-not-allowed"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Status: {user?.emailVerified ? 'Verified' : 'Unverified'}
                </p>
              </div>
            </section>

            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#f24e1e]" />
                <span>Security</span>
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#f24e1e]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#f24e1e]"
                />
              </div>
            </section>
          </div>

          {/* Account Settings & Default Output Format */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#f24e1e]" />
                <span>Account Settings</span>
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Appearance
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'light', label: 'Light Mode', icon: Sun },
                    { id: 'dark', label: 'Dark Mode', icon: Moon },
                  ].map((mode) => {
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setSettings((p) => ({ ...p, theme: mode.id }))}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border ${
                          settings.theme === mode.id
                            ? 'border-[#f24e1e] bg-orange-50 dark:bg-orange-950/40 text-[#f24e1e]'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Auto-download processed files
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Download automatically when compression finishes
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoDownload}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, autoDownload: e.target.checked }))
                  }
                  className="accent-[#f24e1e] w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    UI Click Sound Effects
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Play a subtle tap sound when clicking interactive controls
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.soundEnabled !== false}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, soundEnabled: e.target.checked }))
                  }
                  className="accent-[#f24e1e] w-4 h-4"
                />
              </label>
            </section>

            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <FileOutput className="w-4 h-4 text-[#f24e1e]" />
                <span>Default Output Format</span>
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Image Output Format
                </label>
                <select
                  value={settings.defaultOutputFormat}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, defaultOutputFormat: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#f24e1e]"
                >
                  <option value="original">Keep Original Format</option>
                  <option value="webp">WebP</option>
                  <option value="jpeg">JPEG</option>
                  <option value="png">PNG</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Max Image Width
                </label>
                <select
                  value={settings.maxWidth || ''}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      maxWidth: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#f24e1e]"
                >
                  <option value="">Keep original dimensions</option>
                  <option value="1920">1920px (Full HD)</option>
                  <option value="1280">1280px (HD)</option>
                  <option value="800">800px (Web optimized)</option>
                </select>
              </div>
            </section>
          </div>

          {/* Default Compression Preferences & Privacy Preferences */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#f24e1e]" />
                <span>Default Compression Preferences</span>
              </h2>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Compression Quality
                  </span>
                  <span className="font-bold text-[#f24e1e]">{settings.quality}%</span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="95"
                  step="5"
                  value={settings.quality}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, quality: Number(e.target.value) }))
                  }
                  className="w-full accent-[#f24e1e]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Compression Level
                  </label>
                  <select
                    value={settings.compressionLevel}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, compressionLevel: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <option value="low">Low (Light)</option>
                    <option value="balanced">Balanced</option>
                    <option value="high">High (Max)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Maximum File Size
                  </label>
                  <select
                    value={settings.maxFileSizeMb}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, maxFileSizeMb: Number(e.target.value) }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <option value={5}>5 MB</option>
                    <option value={10}>10 MB</option>
                    <option value={25}>25 MB</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Preserve Metadata (EXIF / PDF)
                </span>
                <input
                  type="checkbox"
                  checked={settings.preserveMetadata}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, preserveMetadata: e.target.checked }))
                  }
                  className="accent-[#f24e1e] w-4 h-4"
                />
              </label>
            </section>

            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#f24e1e]" />
                <span>Privacy Preferences</span>
              </h2>
              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Automatic file deletion after download
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Delete processed files immediately once downloaded
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoDelete}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, autoDelete: e.target.checked }))
                  }
                  className="accent-[#f24e1e] w-4 h-4"
                />
              </label>
              <div className="rounded-xl bg-[#e8f1fc] dark:bg-slate-800 border border-[#d6e5f8] dark:border-slate-700 p-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Uploaded source files are removed immediately after processing. Output files expire
                automatically after <strong>2 hours</strong>.
              </div>
            </section>
          </div>

          {(pwa?.canInstall || pwa?.isInstalled) && (
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Download className="w-4 h-4 text-[#f24e1e]" />
                  <span>Install Compressor App</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {pwa.isInstalled
                    ? 'Compressor is installed on this device for quick standalone access.'
                    : 'Install Compressor on your desktop or mobile home screen for an app-like experience.'}
                </p>
              </div>
              {pwa.isInstalled ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold px-3.5 py-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Installed</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => pwa.promptInstall()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] text-white text-xs font-semibold px-4 py-2.5 shadow-sm hover:brightness-105 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install App</span>
                </button>
              )}
            </section>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingAccount}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] text-white text-sm font-semibold px-6 py-2.5 shadow-sm hover:brightness-105 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {savingAccount && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{savingAccount ? 'Saving...' : 'Save All Settings'}</span>
            </button>
          </div>
        </form>
      </div>

      {toastState !== 'hidden' && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-lg transition-all duration-300 ${
            toastState === 'visible'
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-2 pointer-events-none'
          }`}
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Settings Saved Successfully
          </span>
        </div>
      )}
    </PageShell>
  );
}
