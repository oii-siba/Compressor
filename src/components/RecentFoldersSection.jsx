import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MoreVertical,
  FolderOpen,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import { formatBytes } from '../utils/compressFile';

const DEFAULT_PREVIEWS = {
  images: ['JPG', 'PNG', 'WEBP'],
  documents: ['PDF', 'DOCX', 'TXT'],
  videos: ['MP4', 'MOV', 'AVI'],
  audio: ['WAV', 'MP3', 'OGG'],
  archives: ['ZIP', 'GZ', 'TAR'],
  other: ['SVG', 'CSV', 'HTML'],
};

export default function RecentFoldersSection({ folders, loading, onClearFolder }) {
  const menuRef = useRef(null);
  const navigate = useNavigate();
  const [openMenuId, setOpenMenuId] = useState(null);
  const [previewFolderId, setPreviewFolderId] = useState(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleCardClick = (folder) => {
    const isTouch =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(hover: none)').matches;

    if (isTouch && previewFolderId !== folder.id) {
      setPreviewFolderId(folder.id);
      return;
    }
    navigate(`/dashboard/folder/${folder.id}`);
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">Recent Files</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Smart folders organized automatically by file type
        </p>
      </div>

      {/* Responsive Vertical CSS Grid: 1 col mobile, 2 cols tablet, 3 cols desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-8 pt-6 pb-2">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-[168px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 animate-pulse flex flex-col justify-between"
              >
                <div className="flex justify-between">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800" />
                  <div className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
                <div className="space-y-2">
                  <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-3 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
                </div>
              </div>
            ))
          : folders.map((folder) => {
              const Icon = folder.icon;
              const isMenuOpen = openMenuId === folder.id;
              const isPreviewOpen = previewFolderId === folder.id;

              const previewLabels =
                folder.files.length > 0
                  ? folder.files.slice(0, 3).map((f) => ({
                      ext: f.outputFormat || f.inputFormat || 'FILE',
                      name: f.fileName,
                    }))
                  : (DEFAULT_PREVIEWS[folder.id] || ['FILE', 'DOC', 'IMG']).map((ext) => ({
                      ext,
                      name: '',
                    }));

              return (
                <div key={folder.id} className="folder-3d-wrapper w-full">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handleCardClick(folder)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/dashboard/folder/${folder.id}`);
                      }
                    }}
                    className={`folder-card relative rounded-2xl cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-[#f24e1e]/50 ${
                      isPreviewOpen ? 'is-open' : ''
                    }`}
                  >
                    {/* Back Folder Plate & Tab */}
                    <div
                      className={`absolute inset-0 rounded-2xl border ${
                        folder.isPrimary
                          ? 'bg-[#d93d12] border-[#d93d12]'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                      aria-hidden="true"
                    >
                      <span
                        className={`absolute -top-2.5 left-4 h-3 w-16 rounded-t-lg ${
                          folder.isPrimary
                            ? 'bg-[#e84b1f]'
                            : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      />
                    </div>

                    {/* Emerging Mini File Preview Cards */}
                    <div
                      className="absolute inset-x-0 top-2 flex justify-center pointer-events-none"
                      aria-hidden="true"
                    >
                      {previewLabels.slice(0, 3).map((p, idx) => (
                        <div
                          key={idx}
                          className={`folder-mini-file folder-mini-file-${
                            idx + 1
                          } w-[52px] h-[60px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 shadow-md p-1.5 flex flex-col justify-between`}
                        >
                          <span className="inline-block text-[8.5px] font-extrabold uppercase tracking-tight px-1 py-0.5 rounded bg-orange-50 text-[#f24e1e] w-fit">
                            {p.ext.slice(0, 5)}
                          </span>
                          <div className="space-y-1">
                            <span className="block h-[2px] w-full rounded bg-slate-200 dark:bg-slate-700" />
                            <span className="block h-[2px] w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                            <span className="block h-[2px] w-5/6 rounded bg-slate-100 dark:bg-slate-800" />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Front 3D Folder Lid */}
                    <div
                      className={`folder-lid relative z-10 rounded-2xl border p-5 flex flex-col justify-between min-h-[168px] ${folder.cardClass}`}
                    >
                      <div className="flex items-start justify-between">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center ${folder.accentClass}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>

                        <div
                          className="relative"
                          ref={isMenuOpen ? menuRef : null}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label={`${folder.name} options`}
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === folder.id ? null : folder.id))
                            }
                            className={`p-1 rounded-lg transition-colors ${
                              folder.isPrimary
                                ? 'text-white/85 hover:bg-white/15'
                                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {isMenuOpen && (
                            <div className="absolute right-0 mt-1 w-44 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl py-1 z-30 text-slate-700 dark:text-slate-200">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  navigate(`/dashboard/folder/${folder.id}`);
                                }}
                                className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                              >
                                <FolderOpen className="w-3.5 h-3.5 text-[#f24e1e]" />
                                <span>Open Folder</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  navigate(folder.toolRoute);
                                }}
                                className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                              >
                                <PlusCircle className="w-3.5 h-3.5 text-blue-600" />
                                <span>Add New File</span>
                              </button>
                              {folder.count > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onClearFolder(folder);
                                  }}
                                  className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 text-left"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Clear Folder</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-5">
                        <h3 className="text-[15px] font-bold tracking-tight">{folder.name}</h3>
                        <div
                          className={`mt-1 flex items-center justify-between text-xs ${folder.subTextClass}`}
                        >
                          <span>
                            {folder.count} {folder.count === 1 ? 'file' : 'files'}
                          </span>
                          <span className="font-semibold">{formatBytes(folder.totalSize)}</span>
                        </div>
                        <p className={`mt-1.5 text-[11px] truncate ${folder.subTextClass}`}>
                          {folder.lastActivity
                            ? `Last: ${new Date(folder.lastActivity).toLocaleDateString()}`
                            : 'No activity yet'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
      </div>
    </section>
  );
}
