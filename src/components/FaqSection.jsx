import React, { useCallback, useState } from 'react';
import { Plus, Minus } from 'lucide-react';

const FAQ_ITEMS = [
  {
    question: 'DO MY IMAGES OR VIDEOS LEAVE MY DEVICE?',
    answer:
      'Files uploaded for processing are handled securely over encrypted connections and automatically removed from temporary storage after 2 hours (or immediately upon download when automatic deletion is enabled in Settings).',
  },
  {
    question: 'WHAT FILES CAN I COMPRESS?',
    answer:
      'You can compress JPEG, PNG, WebP, AVIF, and PDF files, bundle documents, audio, and assets into ZIP archives, and compress MP4/MOV videos when FFmpeg is configured on the server.',
  },
  {
    question: 'WILL COMPRESSION MAKE MY IMAGE OR VIDEO LOOK WORSE?',
    answer:
      'No. By default, compressor uses balanced perceptual optimization (75% quality) that dramatically reduces file size while preserving crisp visual detail. You can also adjust quality, output format, and metadata preservation anytime in Compression Options.',
  },
  {
    question: 'HOW DO I GET MY COMPRESSED FILE?',
    answer:
      'Once processing finishes, your compressed file appears immediately with size savings and a Download button. You can also enable Auto-download in Settings or re-download recent files from your Dashboard.',
  },
];

const FaqItem = React.memo(function FaqItem({ item, idx, isOpen, onToggle }) {
  return (
    <div style={{ contain: 'layout style' }}>
      <button
        type="button"
        onClick={() => onToggle(idx)}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-4 px-5 sm:px-7 py-5 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors duration-150 focus:outline-none"
      >
        <span className="text-[12.5px] sm:text-[13.5px] font-bold tracking-[0.04em] text-slate-800 dark:text-slate-100">
          {item.question}
        </span>
        {isOpen ? (
          <Minus className="w-5 h-5 text-[#FF5722] shrink-0" />
        ) : (
          <Plus className="w-5 h-5 text-[#FF5722] shrink-0" />
        )}
      </button>

      {/* Fast, isolated 160ms CSS grid-row expand/collapse */}
      <div
        style={{
          transition:
            'grid-template-rows 160ms cubic-bezier(0.2, 0, 0, 1), opacity 140ms ease',
        }}
        className={`grid ${
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <p className="px-5 sm:px-7 pb-5 text-[13px] sm:text-[13.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {item.answer}
          </p>
        </div>
      </div>
    </div>
  );
});

export default React.memo(function FaqSection() {
  const [openIndex, setOpenIndex] = useState(null);

  const handleToggle = useCallback((idx) => {
    setOpenIndex((prev) => (prev === idx ? null : idx));
  }, []);

  return (
    <section
      aria-labelledby="faq-heading"
      className="relative z-20 w-full max-w-[820px] mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-14 sm:pb-16"
    >
      {/* Top Header */}
      <div className="text-center mb-8 sm:mb-10">
        <span className="inline-block rounded-full bg-[#fff1eb] dark:bg-orange-950/40 text-[#FF5722] text-[11px] font-bold tracking-[0.14em] uppercase px-3.5 py-1">
          QUESTIONS
        </span>

        <h2
          id="faq-heading"
          className="mt-3.5 font-serif font-bold text-[28px] sm:text-[38px] text-[#141414] dark:text-white leading-tight tracking-[-0.02em]"
        >
          Frequently Asked Questions
        </h2>

        <p className="mt-2.5 text-[14px] sm:text-[15px] text-slate-500 dark:text-slate-400 max-w-[520px] mx-auto">
          Everything you need to know before you compress your first image or video.
        </p>
      </div>

      {/* Large White FAQ Card */}
      <div className="bg-white dark:bg-slate-900 rounded-[22px] border border-slate-200/80 dark:border-slate-800 shadow-[0_12px_36px_rgba(15,23,42,0.06)] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {FAQ_ITEMS.map((item, idx) => (
          <FaqItem
            key={item.question}
            item={item}
            idx={idx}
            isOpen={openIndex === idx}
            onToggle={handleToggle}
          />
        ))}
      </div>
    </section>
  );
});
