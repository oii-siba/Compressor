import React from 'react';

export default function HeroSection() {
  return (
    <section className="relative z-20 text-center px-4 sm:px-6 pt-8 sm:pt-10 pb-6 sm:pb-7 max-w-[760px] mx-auto">
      <h1 className="font-serif font-bold text-[#1e1a17] text-[30px] sm:text-[42px] lg:text-[46px] leading-[1.15] tracking-[-0.02em]">
        Compress{' '}
        <span className="relative inline-block italic font-bold">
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

      <p className="mt-4 sm:mt-5 text-[13.5px] sm:text-[14.5px] text-slate-500 leading-[1.6] max-w-[560px] mx-auto font-normal">
        Securely compress PDF, JPEG, PNG, MP4 and 50+ other formats without losing quality.
        Fast online compression tool for images, documents, videos and more.
      </p>
    </section>
  );
}
