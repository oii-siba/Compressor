import {
  Image,
  FileText,
  Video,
  Music,
  FileArchive,
  Folder,
} from 'lucide-react';

export const SMART_FOLDERS = [
  {
    id: 'images',
    name: 'Images',
    description: 'JPG, PNG, WebP, SVG',
    icon: Image,
    isPrimary: true,
    accentClass: 'bg-white/20 text-white',
    cardClass:
      'bg-gradient-to-br from-[#ff6a33] via-[#f8572a] to-[#e53e12] text-white border-transparent shadow-[0_12px_28px_-6px_rgba(242,78,30,0.42)]',
    subTextClass: 'text-white/80',
    toolRoute: '/compress',
  },
  {
    id: 'documents',
    name: 'Documents',
    description: 'PDF, DOCX, TXT, CSV',
    icon: FileText,
    isPrimary: false,
    accentClass: 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400',
    cardClass:
      'bg-gradient-to-br from-white to-blue-50/70 dark:from-slate-900 dark:to-slate-900 text-slate-900 dark:text-white border-blue-100/90 dark:border-slate-800 shadow-xs',
    subTextClass: 'text-slate-500 dark:text-slate-400',
    toolRoute: '/compress',
  },
  {
    id: 'videos',
    name: 'Videos',
    description: 'MP4, MOV, AVI',
    icon: Video,
    isPrimary: false,
    accentClass: 'bg-purple-50 text-purple-600 dark:bg-purple-950/50 dark:text-purple-400',
    cardClass:
      'bg-gradient-to-br from-white to-purple-50/70 dark:from-slate-900 dark:to-slate-900 text-slate-900 dark:text-white border-purple-100/90 dark:border-slate-800 shadow-xs',
    subTextClass: 'text-slate-500 dark:text-slate-400',
    toolRoute: '/compress',
  },
  {
    id: 'audio',
    name: 'Audio',
    description: 'WAV, MP3, OGG',
    icon: Music,
    isPrimary: false,
    accentClass: 'bg-pink-50 text-pink-600 dark:bg-pink-950/50 dark:text-pink-400',
    cardClass:
      'bg-gradient-to-br from-white to-pink-50/70 dark:from-slate-900 dark:to-slate-900 text-slate-900 dark:text-white border-pink-100/90 dark:border-slate-800 shadow-xs',
    subTextClass: 'text-slate-500 dark:text-slate-400',
    toolRoute: '/compress',
  },
  {
    id: 'archives',
    name: 'Archives',
    description: 'ZIP, GZ archives',
    icon: FileArchive,
    isPrimary: false,
    accentClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
    cardClass:
      'bg-gradient-to-br from-white to-amber-50/70 dark:from-slate-900 dark:to-slate-900 text-slate-900 dark:text-white border-amber-100/90 dark:border-slate-800 shadow-xs',
    subTextClass: 'text-slate-500 dark:text-slate-400',
    toolRoute: '/compress',
  },
  {
    id: 'other',
    name: 'Other Files',
    description: 'Misc & custom formats',
    icon: Folder,
    isPrimary: false,
    accentClass: 'bg-teal-50 text-teal-600 dark:bg-teal-950/50 dark:text-teal-400',
    cardClass:
      'bg-gradient-to-br from-white to-teal-50/60 dark:from-slate-900 dark:to-slate-900 text-slate-900 dark:text-white border-teal-100/90 dark:border-slate-800 shadow-xs',
    subTextClass: 'text-slate-500 dark:text-slate-400',
    toolRoute: '/tools',
  },
];

const FORMAT_MAP = {
  images: new Set(['JPG', 'JPEG', 'PNG', 'WEBP', 'AVIF', 'GIF', 'SVG', 'TIFF', 'JPG (ZIP)', 'PNG (ZIP)']),
  documents: new Set(['PDF', 'DOCX', 'DOC', 'TXT', 'CSV', 'HTML']),
  videos: new Set(['MP4', 'MOV', 'AVI', 'MKV', 'WEBM']),
  audio: new Set(['WAV', 'MP3', 'AAC', 'OGG', 'FLAC']),
  archives: new Set(['ZIP', 'GZ', 'RAR', '7Z', 'TAR']),
};

export function categorizeOperation(op) {
  const outFmt = (op.outputFormat || '').toUpperCase().trim();
  const inFmt = (op.inputFormat || '').toUpperCase().trim();
  const extFromName = op.fileName?.includes('.')
    ? op.fileName.split('.').pop().toUpperCase()
    : '';

  const candidates = [outFmt, inFmt, extFromName];

  for (const fmt of candidates) {
    if (!fmt) continue;
    for (const [folderId, set] of Object.entries(FORMAT_MAP)) {
      if (set.has(fmt)) return folderId;
    }
  }
  return 'other';
}

export function groupOperationsByFolder(operations = []) {
  const buckets = {};
  SMART_FOLDERS.forEach((f) => {
    buckets[f.id] = [];
  });

  operations.forEach((op) => {
    const folderId = categorizeOperation(op);
    if (buckets[folderId]) {
      buckets[folderId].push(op);
    } else {
      buckets.other.push(op);
    }
  });

  return SMART_FOLDERS.map((folder) => {
    const files = [...buckets[folder.id]].sort(
      (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
    );
    const totalSize = files.reduce(
      (sum, item) => sum + (Number(item.outputSize) || Number(item.originalSize) || 0),
      0
    );
    const lastActivity = files[0]?.createdAtMs || null;

    return {
      ...folder,
      files,
      count: files.length,
      totalSize,
      lastActivity,
    };
  });
}
