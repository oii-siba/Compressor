import React, { useMemo, useState } from 'react';
import { Search, BookOpen } from 'lucide-react';
import PageShell from '../components/PageShell';

const GLOSSARY_TERMS = [
  {
    term: 'Compression',
    category: 'Compression',
    definition:
      'The process of encoding digital data using fewer bits than the original representation to reduce file size and speed up transfers.',
  },
  {
    term: 'Lossless Compression',
    category: 'Compression',
    definition:
      'A compression method that shrinks file size without discarding any original data, allowing exact bit-for-bit reconstruction (used by PNG and ZIP).',
  },
  {
    term: 'Lossy Compression',
    category: 'Compression',
    definition:
      'A compression method that achieves much smaller file sizes by selectively removing imperceptible visual or audio details (used by JPEG, WebP, and MP4).',
  },
  {
    term: 'ZIP',
    category: 'Formats',
    definition:
      'A widely used archive file format supporting lossless DEFLATE data compression and bundling of multiple files or folders into one package.',
  },
  {
    term: 'PDF',
    category: 'Formats',
    definition:
      'Portable Document Format — a standardized document format preserving fonts, images, and layout across devices. Object stream optimization reduces PDF size.',
  },
  {
    term: 'JPEG',
    category: 'Formats',
    definition:
      'Joint Photographic Experts Group — the most common lossy image format for photographs, offering adjustable quality vs. file size trade-offs.',
  },
  {
    term: 'PNG',
    category: 'Formats',
    definition:
      'Portable Network Graphics — a lossless raster image format supporting alpha transparency, ideal for UI graphics, icons, and screenshots.',
  },
  {
    term: 'WebP',
    category: 'Formats',
    definition:
      'A modern web image format supporting both lossy and lossless compression, typically 25–35% smaller than comparable JPEG or PNG files.',
  },
  {
    term: 'MP4',
    category: 'Formats',
    definition:
      'MPEG-4 Part 14 — a digital multimedia container format commonly used for streaming video and audio with H.264/H.265 compression.',
  },
  {
    term: 'Resolution',
    category: 'Metrics',
    definition:
      'The pixel dimensions (width × height) of an image or video frame. Downscaling oversized dimensions dramatically reduces file size.',
  },
  {
    term: 'Bitrate',
    category: 'Metrics',
    definition:
      'The amount of data processed per second in audio or video streams (measured in kbps or Mbps), directly affecting quality and file size.',
  },
  {
    term: 'File Size',
    category: 'Metrics',
    definition:
      'The storage space occupied by a file on disk, measured in bytes, kilobytes (KB), megabytes (MB), or gigabytes (GB).',
  },
  {
    term: 'Compression Ratio',
    category: 'Metrics',
    definition:
      'The ratio between the uncompressed original size and the compressed output size, often expressed as a percentage of space saved.',
  },
  {
    term: 'Image Optimization',
    category: 'Compression',
    definition:
      'Combining format selection, quality tuning, metadata stripping, and responsive resizing to deliver crisp visuals at minimal byte weight.',
  },
];

const CATEGORIES = ['All', 'Compression', 'Formats', 'Metrics'];

export default function GlossaryPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((item) => {
      const matchesCat = category === 'All' || item.category === category;
      const matchesQuery =
        !q ||
        item.term.toLowerCase().includes(q) ||
        item.definition.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [query, category]);

  return (
    <PageShell>
      <div className="max-w-[960px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="text-center mb-7">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#f24e1e] bg-orange-50 dark:bg-orange-950/40 px-3 py-1 rounded-full">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Compression Glossary</span>
          </span>
          <h1 className="mt-3 font-serif font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
            File Compression Terminology
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Search and explore key concepts behind file compression, formats, and optimization.
          </p>
        </div>

        {/* Search & Category Filters */}
        <div className="bg-[#e8f1fc] dark:bg-slate-900 border border-[#d6e5f8] dark:border-slate-800 rounded-2xl p-3 sm:p-4 mb-6 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search terms (e.g. WebP, Lossless, Bitrate)..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#f24e1e]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  category === cat
                    ? 'bg-[#f24e1e] text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        {filtered.length === 0 ? (
          <div className="text-center py-12 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No glossary terms match "{query}"
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
              className="mt-2 text-xs font-semibold text-[#f24e1e] hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((item) => (
              <article
                key={item.term}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs hover:shadow-md transition-shadow"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">
                    {item.term}
                  </h2>
                  <span className="text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {item.category}
                  </span>
                </div>
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.definition}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}
