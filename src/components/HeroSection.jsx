import React from 'react';

export default function HeroSection() {
  return (
    <section className="saas-section-reveal relative z-20 text-center px-4 sm:px-6 pt-7 sm:pt-10 pb-6 sm:pb-7 max-w-[780px] mx-auto">
      <div className="inline-flex items-center gap-2 rounded-full bg-orange-50/90 dark:bg-orange-950/40 border border-orange-200/70 dark:border-orange-800/60 px-3.5 py-1 text-[11.5px] font-semibold text-[#d93d0e] dark:text-orange-300 shadow-[0_2px_10px_rgba(244,81,30,0.08)] mb-4">
        <span className="w-1.5 h-1.5 rounded-full bg-[#F24E1E] animate-pulse motion-reduce:animate-none" />
        <span>100% Client-Side • Fast &amp; Private</span>
      </div>

      <h1 className="font-serif font-bold text-[#1e1a17] dark:text-white text-[31px] sm:text-[44px] lg:text-[50px] leading-[1.12] tracking-[-0.025em]">
        Compress{' '}
        <span className="relative inline-block italic font-bold saas-heading-accent">
          any file format
          {/* Organic orange-red brush underline matching reference screenshot */}
          <svg
            viewBox="0 0 280 14"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="none"
            className="absolute left-0 -bottom-[4px] sm:-bottom-[6px] w-full h-[8px] sm:h-[10px] pointer-events-none"
            aria-hidden="true"
          >
            <path
              d="M3 8.5C68 3.5 198 2.5 277 7.5"
              stroke="#F24E1E"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
        </span>
        , instantly
      </h1>

      <p className="mt-4 sm:mt-5 text-[13.5px] sm:text-[15px] text-slate-500 dark:text-slate-400 leading-[1.65] max-w-[560px] mx-auto font-normal">
        Securely compress PDF, JPEG, PNG, MP4 and 50+ other formats without losing quality.
        Fast online compression tool for images, documents, videos and more.
      </p>
    </section>
  );
}
