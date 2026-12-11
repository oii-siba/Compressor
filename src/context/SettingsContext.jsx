import React, { createContext, useContext, useEffect, useState } from 'react';
import { setSoundEnabled } from '../utils/uiSound';

const SETTINGS_KEY = 'compressor_settings_v1';

const DEFAULT_SETTINGS = {
  compressionLevel: 'balanced',
  quality: 75,
  maxFileSizeMb: 25,
  preserveMetadata: false,
  maxWidth: null,
  theme: 'light',
  defaultOutputFormat: 'original',
  autoDownload: false,
  autoDelete: false,
  soundEnabled: true,
};

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    setSoundEnabled(settings.soundEnabled !== false);
  }, [settings]);

  const resetSettings = () => setSettings(DEFAULT_SETTINGS);

  return (
    <SettingsContext.Provider
      value={{ settings, setSettings, resetSettings, showSettings, setShowSettings }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
