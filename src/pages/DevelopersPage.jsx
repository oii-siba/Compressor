import React, { useState } from 'react';
import { Code2, Copy, Check, KeyRound, UploadCloud, FileArchive, ArrowLeftRight, AlertCircle } from 'lucide-react';
import PageShell from '../components/PageShell';

const SECTIONS = [
  { id: 'intro', label: 'Introduction', icon: Code2 },
  { id: 'auth', label: 'Authentication', icon: KeyRound },
  { id: 'upload', label: 'File Upload', icon: UploadCloud },
  { id: 'compress', label: 'Compression API', icon: FileArchive },
  { id: 'convert', label: 'Conversion API', icon: ArrowLeftRight },
  { id: 'errors', label: 'Error Codes', icon: AlertCircle },
];

const JS_COMPRESS_EXAMPLE = `const formData = new FormData();
formData.append('files', fileInput.files[0]);
formData.append('settings', JSON.stringify({
  quality: 75,
  compressionLevel: 'balanced',
  preserveMetadata: false,
}));

const response = await fetch('/api/compress', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${token}\`,
  },
  body: formData,
});

const data = await response.json();
console.log(data.files[0].downloadUrl);`;

const JS_CONVERT_EXAMPLE = `const formData = new FormData();
formData.append('files', imageFile);
formData.append('targetFormat', 'webp');

const response = await fetch('/api/convert', {
  method: 'POST',
  body: formData,
});

const { files } = await response.json();
console.log('Converted:', files[0].processedName, files[0].finalSize);`;

export default function DevelopersPage() {
  const [activeSection, setActiveSection] = useState('intro');
  const [copiedId, setCopiedId] = useState(null);

  const copyCode = (id, text) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <PageShell>
      <div className="max-w-[1060px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="text-center mb-8">
          <span className="inline-block text-[11px] font-bold uppercase tracking-[0.14em] text-[#f24e1e] bg-orange-50 dark:bg-orange-950/40 px-3 py-1 rounded-full">
            Developer Documentation
          </span>
          <h1 className="mt-3 font-serif font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
            compressor REST API
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
            Integrate fast image, PDF, and archive compression or format conversion directly into
            your applications.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 items-start">
          {/* Sidebar */}
          <aside className="bg-slate-50/90 dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3 md:sticky md:top-6">
            <p className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              API Reference
            </p>
            <nav className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-1 gap-1 mt-1">
              {SECTIONS.map((sec) => {
                const Icon = sec.icon;
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors text-left ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-[#f24e1e] font-semibold shadow-xs border border-slate-200/70 dark:border-slate-700'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{sec.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Content Area */}
          <div className="min-w-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-8 space-y-8">
            {activeSection === 'intro' && (
              <section className="space-y-4">
                <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                  Introduction
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  The <strong>compressor API</strong> exposes HTTP endpoints for multi-file
                  compression, format conversion, health checks, and authenticated user history. All
                  responses are returned in JSON format, and processed files are available via signed
                  download URLs.
                </p>
                <div className="rounded-xl bg-[#e8f1fc] dark:bg-slate-800 border border-[#d6e5f8] dark:border-slate-700 p-4 text-sm">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">Base URL</p>
                  <code className="text-xs text-slate-700 dark:text-slate-300 mt-1 block">
                    /api (proxied to Express backend on port 5000)
                  </code>
                </div>
              </section>
            )}

            {activeSection === 'auth' && (
              <section className="space-y-4">
                <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                  Authentication
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Obtain a JWT token by calling <code>POST /api/auth/login</code> or{' '}
                  <code>POST /api/auth/register</code>. Pass the token in the{' '}
                  <code>Authorization</code> header for protected endpoints such as{' '}
                  <code>/api/history</code> and <code>/api/auth/me</code>.
                </p>
                <pre className="rounded-xl bg-slate-900 text-slate-100 p-4 text-xs overflow-x-auto">
{`POST /api/auth/login
Content-Type: application/json

{
  "email": "developer@example.com",
  "password": "your-password"
}`}
                </pre>
              </section>
            )}

            {activeSection === 'upload' && (
              <section className="space-y-4">
                <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                  File Upload Format
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  File endpoints accept <code>multipart/form-data</code> with up to{' '}
                  <strong>10 files</strong> per request under the field name <code>files</code>.
                  Maximum file size defaults to 10MB (configurable up to 25MB in settings).
                </p>
                <ul className="list-disc pl-5 text-sm text-slate-600 dark:text-slate-300 space-y-1">
                  <li>
                    <code>files</code>: One or more binary files.
                  </li>
                  <li>
                    <code>settings</code> (optional JSON string): <code>quality</code>,{' '}
                    <code>compressionLevel</code>, <code>maxWidth</code>,{' '}
                    <code>preserveMetadata</code>.
                  </li>
                </ul>
              </section>
            )}

            {activeSection === 'compress' && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                    File Compression API
                  </h2>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-orange-100 text-[#f24e1e]">
                    POST /api/compress
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Compresses JPEG, PNG, WebP, AVIF, PDF, or bundles other files into DEFLATE ZIP
                  archives.
                </p>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => copyCode('compress', JS_COMPRESS_EXAMPLE)}
                    className="absolute top-3 right-3 inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white bg-slate-800 px-2.5 py-1 rounded-md"
                  >
                    {copiedId === 'compress' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === 'compress' ? 'Copied' : 'Copy'}</span>
                  </button>
                  <pre className="rounded-xl bg-slate-900 text-slate-100 p-4 text-xs overflow-x-auto">
                    {JS_COMPRESS_EXAMPLE}
                  </pre>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Response Example (200 OK)
                  </p>
                  <pre className="rounded-xl bg-slate-900 text-emerald-300 p-4 text-xs overflow-x-auto">
{`{
  "files": [
    {
      "originalName": "photo.jpg",
      "processedName": "photo-compressed.jpg",
      "originalSize": 1048576,
      "finalSize": 412300,
      "spaceSaved": 636276,
      "compressionPercentage": 61,
      "outputFormat": "JPG",
      "downloadUrl": "/api/download/comp_123.jpg?name=photo-compressed.jpg"
    }
  ]
}`}
                  </pre>
                </div>
              </section>
            )}

            {activeSection === 'convert' && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                    File Conversion API
                  </h2>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
                    POST /api/convert
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Converts images between <code>jpg</code>, <code>png</code>, <code>webp</code>,
                  merges images into <code>pdf</code>, or archives files into <code>zip</code>.
                </p>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => copyCode('convert', JS_CONVERT_EXAMPLE)}
                    className="absolute top-3 right-3 inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white bg-slate-800 px-2.5 py-1 rounded-md"
                  >
                    {copiedId === 'convert' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === 'convert' ? 'Copied' : 'Copy'}</span>
                  </button>
                  <pre className="rounded-xl bg-slate-900 text-slate-100 p-4 text-xs overflow-x-auto">
                    {JS_CONVERT_EXAMPLE}
                  </pre>
                </div>
              </section>
            )}

            {activeSection === 'errors' && (
              <section className="space-y-4">
                <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                  Error Codes
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 pr-4">Meaning</th>
                        <th className="py-2">Common Cause</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-600 dark:text-slate-300">
                      <tr>
                        <td className="py-2.5 pr-4 font-bold text-amber-600">400</td>
                        <td className="py-2.5 pr-4">Bad Request</td>
                        <td className="py-2.5">Missing files or unsupported conversion target.</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 font-bold text-red-600">401</td>
                        <td className="py-2.5 pr-4">Unauthorized</td>
                        <td className="py-2.5">Missing or expired JWT Bearer token.</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 font-bold text-red-600">413</td>
                        <td className="py-2.5 pr-4">Payload Too Large</td>
                        <td className="py-2.5">Uploaded file exceeds size limit.</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 font-bold text-slate-700 dark:text-slate-200">500</td>
                        <td className="py-2.5 pr-4">Server Error</td>
                        <td className="py-2.5">Unexpected processing failure.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
