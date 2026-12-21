import React from 'react';
import Navbar from './Navbar';
import FloatingFileIcons from './FloatingFileIcons';
import SettingsModal from './SettingsModal';

export default function PageShell({ children, showFloatingIcons = false }) {
  return (
    <div className="vibrant-page-bg w-full flex items-center justify-center p-2.5 sm:p-4 md:p-6">
      <main className="central-panel dark:bg-none dark:bg-slate-950 transition-colors duration-200 relative w-[95%] sm:w-[93%] md:w-[92%] max-w-[1360px] rounded-[18px] sm:rounded-[22px] overflow-hidden flex flex-col justify-between min-h-[calc(100vh-1.25rem)] sm:min-h-[calc(100vh-2rem)] md:min-h-[calc(100vh-3rem)]">
        {/* Subtle ambient orange SaaS glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[min(720px,90%)] h-56 rounded-full bg-gradient-to-b from-orange-400/12 via-orange-300/5 to-transparent dark:from-orange-500/10 blur-3xl z-0"
        />
        {showFloatingIcons && <FloatingFileIcons />}
        <Navbar />
        <div className="relative z-20 flex-1 flex flex-col">{children}</div>
        <SettingsModal />
      </main>
    </div>
  );
}
