import React from 'react';
import { Link } from 'react-router-dom';
import { CompressorLogoMark } from './CompressorLogo';

export default React.memo(function LandingFooterSection() {
  return (
    <div className="relative z-20 w-full max-w-[1040px] mx-auto px-4 sm:px-6 pt-2 pb-8 sm:pb-10 space-y-12">
      {/* Final CTA Card */}
      <section
        aria-labelledby="final-cta-heading"
        className="relative overflow-hidden bg-gradient-to-b from-[#FFFAF7] to-white dark:from-slate-900 dark:to-slate-900 rounded-[24px] border border-orange-100/90 dark:border-slate-800 shadow-[0_18px_48px_rgba(244,81,30,0.08),0_6px_20px_rgba(15,23,42,0.04)] px-6 sm:px-12 py-12 sm:py-16 text-center"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[420px] h-40 rounded-full bg-orange-400/15 blur-3xl"
        />
        <h2
          id="final-cta-heading"
          className="relative font-serif font-bold text-[28px] sm:text-[40px] text-[#141414] dark:text-white leading-[1.14] tracking-[-0.025em]"
        >
          Ready to <span className="saas-heading-accent">optimize</span> your media?
        </h2>

        <p className="relative mt-3.5 text-[14px] sm:text-[15.5px] text-slate-500 dark:text-slate-400 max-w-[540px] mx-auto leading-relaxed">
          Get started now with zero limitations. Images and videos stay 100% locally saved inside
          your device.
        </p>

        <div className="relative mt-7">
          <Link
            to="/compress"
            className="inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] hover:from-[#ff6a3c] hover:to-[#e03e12] text-white text-[12px] font-bold tracking-[0.08em] uppercase px-8 py-4 shadow-[0_10px_26px_rgba(239,68,23,0.3)] transition-all hover:-translate-y-0.5 active:scale-[0.98]"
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
          Made with <span aria-label="love">❤️</span> by{' '}
          <a
            href="https://github.com/oii-siba"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#F4511E] hover:underline underline-offset-4 transition-colors"
          >
            Siba
          </a>
        </p>
      </footer>
    </div>
  );
});
