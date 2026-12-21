import React, { useEffect, useRef, useState } from 'react';
import {
  CloudUpload,
  Folder,
  HardDrive,
  Image as ImageIcon,
  FileText,
  Video,
  Music,
  FileArchive,
  CheckCircle2,
  Presentation,
  AlertTriangle,
  Crown,
} from 'lucide-react';

const SAMPLE_FILES = [
  { name: 'hero-banner.png', size: '2.4 MB', status: 'Compressed', icon: ImageIcon, color: 'text-pink-600 bg-pink-50' },
  { name: 'product-shot.jpg', size: '1.8 MB', status: 'Compressed', icon: ImageIcon, color: 'text-orange-600 bg-orange-50' },
  { name: 'annual-report.pdf', size: '4.2 MB', status: 'Optimized', icon: FileText, color: 'text-blue-600 bg-blue-50' },
  { name: 'promo-clip.mp4', size: '12.6 MB', status: 'Compressed', icon: Video, color: 'text-purple-600 bg-purple-50' },
  { name: 'podcast-intro.wav', size: '3.1 MB', status: 'Optimized', icon: Music, color: 'text-emerald-600 bg-emerald-50' },
  { name: 'brand-assets.zip', size: '5.4 MB', status: 'Archived', icon: FileArchive, color: 'text-amber-600 bg-amber-50' },
];

const SAMPLE_STORAGE = [
  { label: 'Photos', size: '48 GB', pct: 38, color: 'bg-[#f24e1e]' },
  { label: 'Documents', size: '24 GB', pct: 19, color: 'bg-blue-500' },
  { label: 'Videos', size: '42 GB', pct: 33, color: 'bg-purple-500' },
  { label: 'Other Files', size: '14 GB', pct: 10, color: 'bg-amber-500' },
];

const EMERGING_FILES = [
  { name: 'image.png', icon: ImageIcon, badge: 'bg-pink-50 text-pink-600' },
  { name: 'document.pdf', icon: FileText, badge: 'bg-blue-50 text-blue-600' },
  { name: 'video.mp4', icon: Video, badge: 'bg-purple-50 text-purple-600' },
  { name: 'presentation.pptx', icon: Presentation, badge: 'bg-amber-50 text-amber-600' },
];

export default function HowItWorksSection() {
  const listRef = useRef(null);
  const folderRef = useRef(null);
  const [hovered, setHovered] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);

  useEffect(() => {
    const onOutside = (e) => {
      if (folderRef.current && !folderRef.current.contains(e.target)) {
        setFolderOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
    };
  }, []);

  // Smooth continuous vertical scrolling while mouse hovers Card 1; pauses on leave
  useEffect(() => {
    if (!hovered) return;
    const el = listRef.current;
    if (!el || el.scrollHeight <= el.clientHeight) return;

    let rafId;
    const step = () => {
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) {
        el.scrollTop = 0;
      } else {
        el.scrollTop += 0.65;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);

    return () => cancelAnimationFrame(rafId);
  }, [hovered]);

  return (
    <section
      aria-labelledby="how-compressor-works-heading"
      className="relative z-20 w-full max-w-[1040px] mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-12 sm:pb-16"
    >
      <div className="text-center max-w-[600px] mx-auto mb-9">
        <h2
          id="how-compressor-works-heading"
          className="font-serif font-bold text-[28px] sm:text-[36px] text-[#1e1a17] dark:text-white leading-[1.15] tracking-[-0.025em]"
        >
          How <span className="saas-heading-accent">Compressor</span> Works
        </h2>
        <p className="mt-2.5 text-[14px] sm:text-[15px] text-slate-500 dark:text-slate-400 leading-relaxed">
          From upload to download, optimize your files in just a few simple steps.
        </p>
      </div>

      {/* Three Visual Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        {/* Left Card – Upload Your Files */}
        <article
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className="how-step-card bg-white dark:bg-slate-900 rounded-[22px] border border-slate-200/80 dark:border-slate-800 shadow-[0_10px_30px_rgba(15,23,42,0.06)] p-5 flex flex-col justify-between min-h-[345px]"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#f24e1e] mb-2">
              Upload Your Files
            </p>
            <div className="rounded-2xl border-[1.5px] border-dashed border-slate-200 dark:border-slate-700 bg-[#f6f9fe] dark:bg-slate-950 p-3.5 text-center">
              <CloudUpload className="w-6 h-6 text-[#f24e1e] mx-auto mb-1" />
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Drag and drop files
              </p>
              <span className="mt-2 inline-block rounded-lg bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] text-white text-[11px] font-semibold px-3 py-1 shadow-xs">
                Select Files
              </span>
            </div>
          </div>

          {/* Vertically Scrollable Sample File List (auto-scrolls on hover) */}
          <div
            ref={listRef}
            className="mt-3 h-[152px] overflow-y-auto minimal-scrollbar rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-2.5"
          >
            <ul className="space-y-2">
              {SAMPLE_FILES.map((file) => {
                const Icon = file.icon;
                return (
                  <li
                    key={file.name}
                    className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-lg px-2.5 py-2 border border-slate-200/70 dark:border-slate-800 shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${file.color}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {file.name}
                        </p>
                        <p className="text-[10px] text-slate-400">{file.size}</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full shrink-0">
                      <CheckCircle2 className="w-2.5 h-2.5" />
                      <span>{file.status}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </article>

        {/* Middle Card – Choose Your Settings (Interactive 3D Orange Folder) */}
        <article
          ref={folderRef}
          onClick={() => setFolderOpen((prev) => !prev)}
          role="button"
          tabIndex={0}
          aria-expanded={folderOpen}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setFolderOpen((prev) => !prev);
            }
          }}
          className={`how-folder-3d relative pt-10 min-h-[345px] flex flex-col cursor-pointer select-none focus:outline-none ${
            folderOpen ? 'is-open' : ''
          }`}
        >
          <div className="how-folder-container relative flex-1 flex flex-col">
            {/* Back Folder Plate & Tab */}
            <div
              className="absolute inset-0 rounded-[22px] bg-[#d93c11] shadow-md"
              aria-hidden="true"
            >
              <div className="absolute -top-3.5 left-5 h-4 w-24 rounded-t-xl bg-[#f25224]" />
            </div>

            {/* 4 Overlapping Paper-Stack File Cards Emerging From Behind Front Folder */}
            <div
              className="absolute inset-x-0 top-1 flex justify-center pointer-events-none z-10"
              aria-hidden="true"
            >
              {EMERGING_FILES.map((file, idx) => {
                const Icon = file.icon;
                return (
                  <div
                    key={file.name}
                    className={`how-emerging-file how-emerging-file-${
                      idx + 1
                    } absolute w-[96px] h-[112px] rounded-2xl bg-[#fbfcfe] dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 shadow-[0_10px_24px_rgba(15,23,42,0.12)] p-2.5 flex flex-col justify-between`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center ${file.badge}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span className="w-2 h-2 rounded-full bg-slate-200 dark:bg-slate-700" />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[9.5px] font-bold text-slate-700 dark:text-slate-200 truncate">
                        {file.name}
                      </p>
                      <span className="block h-[2.5px] w-full rounded-full bg-slate-200/80 dark:bg-slate-700" />
                      <span className="block h-[2.5px] w-2/3 rounded-full bg-slate-100 dark:bg-slate-800" />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Front 3D Folder Lid */}
            <div className="how-folder-lid relative z-20 flex-1 rounded-[22px] bg-gradient-to-br from-[#ff6a33] via-[#f8572a] to-[#e53e12] text-white p-6 shadow-[0_18px_38px_-10px_rgba(242,78,30,0.48)] flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center">
                  <Folder className="w-5 h-5 text-white" />
                </div>
                <span className="text-[11px] font-semibold bg-white/20 px-2.5 py-1 rounded-full">
                  Choose Your Settings
                </span>
              </div>

              <div className="my-4">
                <p className="text-xs uppercase tracking-wider text-white/75 font-semibold">
                  Smart Category
                </p>
                <h3 className="mt-1 font-serif text-3xl font-bold">Images</h3>
                <p className="mt-1 text-xs text-white/85">
                  Quality 75% • WebP &amp; JPEG optimization
                </p>
              </div>

              <div className="pt-4 border-t border-white/20 flex items-center justify-between text-xs">
                <div>
                  <p className="text-white/75 text-[11px]">Sample Files</p>
                  <p className="font-bold text-base">248 files</p>
                </div>
                <div className="text-right">
                  <p className="text-white/75 text-[11px]">Avg. Savings</p>
                  <p className="font-bold text-base">62% smaller</p>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* Right Card – Download Your Files (Cloud Storage Full Notification) */}
        <article className="how-step-card bg-white dark:bg-slate-900 rounded-[22px] border border-slate-200/80 dark:border-slate-800 shadow-[0_10px_30px_rgba(15,23,42,0.06)] p-5 flex flex-col justify-between min-h-[345px] md:col-span-2 lg:col-span-1">
          <div className="space-y-3">
            {/* Header + Storage Full Badge */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-[#f24e1e] flex items-center justify-center">
                  <HardDrive className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#f24e1e]">
                    Download Your Files
                  </p>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    128 GB / 128 GB Used
                  </h3>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[10px] font-bold px-2 py-1 rounded-full border border-red-200/70 dark:border-red-900">
                <AlertTriangle className="w-3 h-3" />
                <span>100%</span>
              </span>
            </div>

            {/* 100% Filled Segmented Progress Bar */}
            <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
              {SAMPLE_STORAGE.map((cat) => (
                <div
                  key={cat.label}
                  style={{ width: `${cat.pct}%` }}
                  className={`h-full ${cat.color} transition-all duration-500`}
                />
              ))}
            </div>

            {/* Warning Text & Message */}
            <div className="rounded-xl bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200/70 dark:border-orange-900/50 p-3">
              <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#f24e1e] shrink-0" />
                <span>Your storage is full!</span>
              </p>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                You&apos;ve used all 128 GB of your storage. Upgrade your plan to get more space.
              </p>
            </div>

            {/* Prominent Orange Gradient Upgrade Plan Button (Decorative) */}
            <button
              type="button"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] hover:from-[#ff6a3c] hover:to-[#e03e12] text-white text-xs font-semibold py-2.5 shadow-[0_6px_16px_rgba(234,67,21,0.28)] transition-all active:scale-[0.99]"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Upgrade Plan</span>
            </button>
          </div>

          {/* Decorative Storage Breakdown */}
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-x-3 gap-y-1.5">
            {SAMPLE_STORAGE.map((cat) => (
              <div
                key={cat.label}
                className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${cat.color}`} />
                  <span className="truncate">{cat.label}</span>
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-100 shrink-0">
                  {cat.size}
                </span>
              </div>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}
