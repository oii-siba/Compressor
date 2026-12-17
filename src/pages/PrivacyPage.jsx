import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CompressorLogoMark } from '../components/CompressorLogo';

const COLLECTED_INFO = [
  {
    label: 'Media Files & Content',
    detail: '0 bytes collected (100% local)',
  },
  {
    label: 'Google Authentication',
    detail: 'Email and name to track lifetime processed quota',
  },
  {
    label: 'Payment Processing',
    detail: 'PCI-DSS compliant handling via Dodo Payments (we never see card data)',
  },
  {
    label: 'Anonymous Telemetry',
    detail: 'Vercel Analytics aggregate metrics (page speed, device type)',
  },
  {
    label: 'Theme Preference',
    detail: 'Stored in browser localStorage only',
  },
];

export default function PrivacyPage() {
  const navClass = ({ isActive }) =>
    `text-[13.5px] font-medium transition-colors ${
      isActive
        ? 'text-[#f24e1e] font-semibold'
        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <div className="min-h-screen bg-[#FFFAF7] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Header / Navigation */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-6">
            <Link to="/" className="flex items-center gap-2 shrink-0" aria-label="Home">
              <CompressorLogoMark className="w-7 h-7" />
            </Link>
            <nav className="flex items-center gap-3 sm:gap-5" aria-label="Legal navigation">
              <NavLink to="/privacy" className={navClass}>
                Privacy
              </NavLink>
              <NavLink to="/terms" className={navClass}>
                Terms
              </NavLink>
            </nav>
          </div>

          <Link
            to="/home"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] hover:from-[#ff6a3c] hover:to-[#e03e12] text-white text-[13px] font-semibold px-4 py-2 shadow-xs transition-all"
          >
            <span>Open App</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[780px] w-full mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="pb-8 border-b border-slate-200/80 dark:border-slate-800">
          <h1 className="font-serif font-bold text-4xl sm:text-5xl text-[#141414] dark:text-white tracking-[-0.02em]">
            Privacy Policy
          </h1>
          <p className="mt-3 text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
            Last updated: September 2026 • 4 min read • Zero-Knowledge Architecture
          </p>
          <p className="mt-5 text-[15px] sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Compressor processes 100% of images and videos locally inside your browser sandbox using
            WebAssembly. Your media files are never uploaded to, stored on, or transmitted across
            our servers.
          </p>
        </div>

        <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
          {/* 01 */}
          <section className="py-8 space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#141414] dark:text-white">
              <span className="text-[#f24e1e] mr-2">01.</span>
              Local In-Browser Processing (No Server Uploads)
            </h2>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Compressor is architected from the ground up using modern client-side standards:
              WebAssembly (WASM), HTML5 Canvas, WebCodecs, and Web Workers.
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              When you drag and drop photos or videos into the app, all compression, resizing, and
              format conversion occurs purely in your device&apos;s volatile memory (RAM).
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              At no point during optimization does any file leave your browser sandbox or traverse
              any network connection to our servers.
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Because your files never reach our systems, server-side data leaks, unauthorized
              access, and third-party snooping are physically impossible.
            </p>
          </section>

          {/* 02 */}
          <section className="py-8 space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#141414] dark:text-white">
              <span className="text-[#f24e1e] mr-2">02.</span>
              Client-Side Machine Learning Safety Screening
            </h2>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              To maintain acceptable use standards without compromising user confidentiality,
              Compressor utilizes client-side machine learning (TensorFlow.js MobileNet) for
              automated screening.
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-100">Local Execution:</strong> The
              screening model runs entirely inside your browser sandbox via WebGL or CPU threads. No
              image frames, previews, or prediction embeddings are transmitted to any server.
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-100">Automated Rejection:</strong>{' '}
              Files flagged by the on-device model as explicit or prohibited are immediately halted
              from processing and cleared from volatile memory.
            </p>
          </section>

          {/* 03 */}
          <section className="py-8 space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#141414] dark:text-white">
              <span className="text-[#f24e1e] mr-2">03.</span>
              Prohibited Content &amp; User Responsibility
            </h2>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Because Compressor executes locally with zero server storage, you retain sole and
              exclusive legal liability for all content selected or processed on your hardware.
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-100">Strict Prohibition:</strong>{' '}
              Users are strictly prohibited from using Compressor to process child sexual abuse
              material (CSAM), non-consensual intimate imagery, hardcore explicit pornography,
              violent depictions, or copyright-infringing assets. Any such use is solely the
              user&apos;s legal liability.
            </p>
          </section>

          {/* 04 */}
          <section className="py-8 space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#141414] dark:text-white">
              <span className="text-[#f24e1e] mr-2">04.</span>
              End-to-End Filename Encryption
            </h2>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              When authenticated users download optimized files, minimal statistics (byte counts
              and file extensions) are logged to track the 50 MB free quota or Pro status.
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              To protect confidential file names, all file titles are encrypted on the server using
              AES-256-GCM authenticated encryption before storage.
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Your personal or corporate file titles are never exposed in plaintext in any database
              records or analytics tables.
            </p>
          </section>

          {/* 05 */}
          <section className="py-8 space-y-4">
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#141414] dark:text-white">
              <span className="text-[#f24e1e] mr-2">05.</span>
              Information We Collect &amp; Why
            </h2>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {COLLECTED_INFO.map((item) => (
                <div
                  key={item.label}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4"
                >
                  <span className="text-[13.5px] font-bold text-slate-800 dark:text-slate-100">
                    {item.label}
                  </span>
                  <span className="text-[13.5px] text-slate-600 dark:text-slate-400 sm:text-right">
                    {item.detail}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 06 */}
          <section className="py-8 space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#141414] dark:text-white">
              <span className="text-[#f24e1e] mr-2">06.</span>
              Global Regulatory Compliance (GDPR &amp; CCPA)
            </h2>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              By minimizing data collection and refusing to ingest files, Compressor satisfies
              privacy-by-design under the EU General Data Protection Regulation (GDPR) and
              California Consumer Privacy Act (CCPA).
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-100">
                Right to Access &amp; Erasure:
              </strong>{' '}
              You can view all metrics in your dashboard or request complete account deletion at any
              time.
            </p>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-100">No Data Brokering:</strong> We
              do not sell, rent, or monetize personal data or usage patterns.
            </p>
          </section>

          {/* 07 */}
          <section className="py-8 space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#141414] dark:text-white">
              <span className="text-[#f24e1e] mr-2">07.</span>
              Contact &amp; Data Requests
            </h2>
            <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
              For privacy inquiries, questions about our zero-upload architecture, or deletion
              requests, contact our team at:{' '}
              <a
                href="mailto:maitysibsankar@gmail.com"
                className="font-semibold text-[#f24e1e] hover:underline"
              >
                maitysibsankar@gmail.com
              </a>
            </p>

            <div className="pt-4">
              <Link
                to="/terms"
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-slate-800 dark:text-slate-100 hover:text-[#f24e1e] transition-colors"
              >
                <span>Read our usage conditions: Terms and Conditions →</span>
              </Link>
            </div>
          </section>
        </div>
      </main>

      {/* Privacy Page Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-6 flex flex-col md:flex-row items-center justify-between gap-4 text-[13px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <CompressorLogoMark className="w-7 h-7 shrink-0" />
            <span>© 2026 Compressor. 100% in-browser processing.</span>
          </div>

          <div className="flex items-center gap-5 font-medium">
            <Link to="/terms" className="hover:text-slate-900 dark:hover:text-white">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-slate-900 dark:hover:text-white">
              Privacy
            </Link>
            <Link to="/" className="hover:text-slate-900 dark:hover:text-white">
              Home
            </Link>
          </div>

          <p className="font-medium text-slate-600 dark:text-slate-300">
            Made with ❤️ by Siba
          </p>
        </div>
      </footer>
    </div>
  );
}
