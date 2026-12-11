import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import PageShell from '../components/PageShell';

export default function TermsPage() {
  return (
    <PageShell>
      <div className="max-w-[780px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#f24e1e]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </Link>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#f24e1e]" />
            <h1 className="font-serif font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              Terms of Service
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            By using compressor, you agree to upload only files you own or have permission to
            process. Executable scripts and harmful file types are blocked automatically.
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Processed outputs are provided as-is for temporary download. Please retain your own
            copies of original files before deleting or overwriting them.
          </p>
        </div>
      </div>
    </PageShell>
  );
}
