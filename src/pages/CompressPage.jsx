import React, { Suspense, lazy, useState } from 'react';
import { Image, FileText, FileArchive, Video } from 'lucide-react';
import PageShell from '../components/PageShell';
import UploadSection from '../components/UploadSection';

const VideoCompressorSection = lazy(() => import('../components/VideoCompressorSection'));
const ZipCreatorSection = lazy(() => import('../components/ZipCreatorSection'));

const MODES = [
  { id: 'image', label: 'Image Compression', desc: 'JPEG, PNG, WebP & AVIF', icon: Image },
  { id: 'pdf', label: 'PDF Compression', desc: 'Optimize PDF streams', icon: FileText },
  { id: 'zip', label: 'ZIP Creation', desc: 'Bundle files into .zip', icon: FileArchive },
  { id: 'video', label: 'Video Compression', desc: 'MP4, MOV, WebM (Local)', icon: Video },
];

export default function CompressPage() {
  const [mode, setMode] = useState('image');

  return (
    <PageShell>
      <div className="max-w-[920px] w-full mx-auto px-4 sm:px-6 pt-8 pb-4 text-center">
        <h1 className="font-serif font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
          Compress Files
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Reduce file sizes while preserving visual clarity and document integrity.
        </p>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`p-3.5 rounded-2xl border transition-all ${
                  active
                    ? 'border-[#f24e1e] bg-orange-50/60 dark:bg-orange-950/30 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-5 h-5 mb-2 ${active ? 'text-[#f24e1e]' : 'text-slate-500'}`} />
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{m.label}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{m.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pb-10">
        {mode === 'video' ? (
          <Suspense
            fallback={
              <div className="max-w-[780px] mx-auto px-4 py-12 text-center text-xs text-slate-500">
                Loading local video compressor...
              </div>
            }
          >
            <VideoCompressorSection />
          </Suspense>
        ) : mode === 'zip' ? (
          <Suspense
            fallback={
              <div className="max-w-[780px] mx-auto px-4 py-12 text-center text-xs text-slate-500">
                Loading ZIP archiver...
              </div>
            }
          >
            <ZipCreatorSection />
          </Suspense>
        ) : (
          <UploadSection initialOperation="compress" />
        )}
      </div>
    </PageShell>
  );
}
