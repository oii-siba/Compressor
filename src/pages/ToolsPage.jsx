import React from 'react';
import { Link } from 'react-router-dom';
import {
  Image,
  FileText,
  FileArchive,
  Video,
  ArrowLeftRight,
  FileImage,
  ArrowRight,
} from 'lucide-react';
import PageShell from '../components/PageShell';

const TOOL_CARDS = [
  {
    title: 'Image Compressor',
    desc: 'Shrink JPEG, PNG, WebP, and AVIF images without noticeable quality loss.',
    to: '/compress',
    icon: Image,
    color: 'text-[#f24e1e] bg-orange-50 dark:bg-orange-950/40',
  },
  {
    title: 'PDF Compressor',
    desc: 'Optimize PDF object streams and strip unnecessary metadata.',
    to: '/compress',
    icon: FileText,
    color: 'text-red-600 bg-red-50 dark:bg-red-950/40',
  },
  {
    title: 'ZIP Archiver',
    desc: 'Bundle multiple documents, audio, or assets into a compressed .zip archive.',
    to: '/compress',
    icon: FileArchive,
    color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40',
  },
  {
    title: 'JPG / PNG to WebP',
    desc: 'Convert legacy images to modern WebP for faster websites.',
    to: '/convert?to=webp',
    icon: ArrowLeftRight,
    color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40',
  },
  {
    title: 'Images to PDF',
    desc: 'Combine one or more JPG, PNG, or WebP images into a single PDF document.',
    to: '/convert?to=pdf',
    icon: FileImage,
    color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/40',
  },
  {
    title: 'Video Compressor',
    desc: 'Compress MP4 and MOV videos when FFmpeg is configured on the server.',
    to: '/compress',
    icon: Video,
    color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40',
  },
];

export default function ToolsPage() {
  return (
    <PageShell>
      <div className="max-w-[980px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="text-center mb-8">
          <h1 className="font-serif font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
            All Compression &amp; Conversion Tools
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Choose a specialized tool below to start processing your files immediately.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TOOL_CARDS.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.title}
                to={tool.to}
                className="group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs hover:shadow-md hover:border-[#f24e1e]/40 transition-all flex flex-col justify-between"
              >
                <div>
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3.5 ${tool.color}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white group-hover:text-[#f24e1e] transition-colors">
                    {tool.title}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {tool.desc}
                  </p>
                </div>

                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#f24e1e]">
                  <span>Open tool</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </PageShell>
  );
}
