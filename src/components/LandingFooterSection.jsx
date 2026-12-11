import React from 'react';
import { Link } from 'react-router-dom';
import { CompressorLogoMark } from './CompressorLogo';

export default React.memo(function LandingFooterSection() {
  return (
    <div className="relative z-20 w-full max-w-[1040px] mx-auto px-4 sm:px-6 pt-2 pb-8 sm:pb-10 space-y-12">
      {/* Final CTA Card */}
      <section
        aria-labelledby="final-cta-heading"
        className="bg-[#FFFAF7] dark:bg-slate-900 rounded-[24px] border border-slate-200/80 dark:border-slate-800 shadow-[0_14px_40px_rgba(15,23,42,0.06)] px-6 sm:px-12 py-12 sm:py-16 text-center"
      >
        <h2
          id="final-cta-heading"
          className="font-serif font-bold text-[28px] sm:text-[40px] text-[#141414] dark:text-white leading-tight tracking-[-0.02em]"
        >
          Ready to optimize your media?
        </h2>

        <p className="mt-3.5 text-[14px] sm:text-[15.5px] text-slate-500 dark:text-slate-400 max-w-[540px] mx-auto leading-relaxed">
          Get started now with zero limitations. Images and videos stay 100% locally saved inside
          your device.
        </p>

        <div className="mt-7">
          <Link
            to="/compress"
            className="inline-flex items-center justify-center rounded-full bg-[#141414] hover:bg-black dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 text-white text-[12px] font-bold tracking-[0.08em] uppercase px-8 py-4 shadow-[0_10px_24px_rgba(20,20,20,0.18)] transition-all hover:-translate-y-0.5 active:scale-[0.98]"
          >
            START COMPRESSING
          </Link>
        </div>
      </section>

      {/* Clean Horizontal Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800 pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left text-[13px] text-slate-500 dark:text-slate-400">
        {/* Left: Logo + Copyright */}
        <div className="flex items-center justify-center md:justify-start flex-wrap md:flex-nowrap gap-[14px]">
          <CompressorLogoMark className="w-[28px] h-[28px] shrink-0" />
          <span className="text-[14px] leading-snug text-[#64748b] dark:text-slate-400">
            © 2026 Compressor. 100% client-side compression. No files stored.
          </span>
        </div>

        {/* Middle: Legal Links */}
        <div className="flex items-center gap-5 font-medium">
          <Link
            to="/privacy"
            className="hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            Privacy Policy
          </Link>
          <Link
            to="/terms"
            className="hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            Terms of Service
          </Link>
        </div>

        {/* Right: Creator Credit */}
        <p className="font-medium text-slate-600 dark:text-slate-300">
          Made with <span aria-label="love">❤️</span> by Siba
        </p>
      </footer>
    </div>
  );
});
