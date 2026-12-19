import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Cloud,
  FileText,
  Folder,
  Loader2,
  RefreshCw,
  Search,
  Unplug,
  X,
} from 'lucide-react';
import { formatBytes } from '../utils/compressFile';

const BLOCKED_EXTS = new Set(['EXE', 'BAT', 'CMD', 'SH', 'MSI', 'DLL', 'COM', 'PS1']);

export default function CloudImportModal({
  isOpen,
  onClose,
  onImportFiles,
  pendingCloudAuth = null,
  onClearPendingCloudAuth = null,
}) {
  const [providerStatus, setProviderStatus] = useState({
    googleDrive: false,
    dropbox: false,
    redirectUris: {},
    missing: {},
  });
  const [statusLoading, setStatusLoading] = useState(false);
  const [lastAttemptProvider, setLastAttemptProvider] = useState(null);

  const [activeProvider, setActiveProvider] = useState(null); // 'google' | 'dropbox' | null
  const [sessions, setSessions] = useState({ google: null, dropbox: null });
  const [connectingProvider, setConnectingProvider] = useState(null);

  const [files, setFiles] = useState([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [importing, setImporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');

  // Folder navigation stacks
  const [googleStack, setGoogleStack] = useState([{ id: 'root', name: 'My Drive' }]);
  const [dropboxStack, setDropboxStack] = useState([{ path: '', name: 'Dropbox' }]);

  const popupRef = useRef(null);
  const popupPollRef = useRef(null);

  const fetchProviderStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/cloud/status');
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(
          `Cloud Import backend is unreachable (HTTP ${res.status}). Start the Express server (npm run server) to enable OAuth.`
        );
      }
      setProviderStatus({
        googleDrive: Boolean(data.googleDrive),
        dropbox: Boolean(data.dropbox),
        redirectUris: data.redirectUris || {},
        missing: data.missing || {},
      });
    } catch (err) {
      setError(
        err?.message ||
          'Cloud Import backend is unreachable. Start the Express server (npm run server) to enable OAuth.'
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setError('');
      fetchProviderStatus();
    } else if (popupPollRef.current) {
      clearInterval(popupPollRef.current);
      popupPollRef.current = null;
    }
  }, [isOpen, fetchProviderStatus]);

  const loadFiles = useCallback(
    async (provider, sessionId, locationTarget, query = '') => {
      if (!sessionId) return;
      setLoadingFiles(true);
      setError('');
      setSelectedIds(new Set());
      try {
        let url = '';
        if (provider === 'google') {
          const params = new URLSearchParams({ folderId: locationTarget || 'root' });
          if (query.trim()) params.set('q', query.trim());
          url = `/api/cloud/google/files?${params.toString()}`;
        } else {
          const params = new URLSearchParams({ path: locationTarget || '' });
          url = `/api/cloud/dropbox/files?${params.toString()}`;
        }

        const res = await fetch(url, {
          headers: { 'x-cloud-session': sessionId },
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          setSessions((prev) => ({ ...prev, [provider]: null }));
          throw new Error(data.error || 'Session expired. Please reconnect your account.');
        }
        if (!res.ok) {
          throw new Error(data.error || 'Unable to load files from cloud provider.');
        }
        setFiles(data.files || []);
      } catch (err) {
        setFiles([]);
        setError(err?.message || 'Failed to load files.');
      } finally {
        setLoadingFiles(false);
      }
    },
    []
  );

  useEffect(() => {
    const onMessage = (event) => {
      if (event.data?.type !== 'COMPRESSOR_CLOUD_AUTH') return;
      if (popupPollRef.current) {
        clearInterval(popupPollRef.current);
        popupPollRef.current = null;
      }
      setConnectingProvider(null);

      const { provider, sessionId, error: authError } = event.data;
      if (authError) {
        setError(authError);
        return;
      }
      if (sessionId && provider) {
        setSessions((prev) => ({ ...prev, [provider]: sessionId }));
        setActiveProvider(provider);
        if (provider === 'google') {
          setGoogleStack([{ id: 'root', name: 'My Drive' }]);
          loadFiles('google', sessionId, 'root', '');
        } else {
          setDropboxStack([{ path: '', name: 'Dropbox' }]);
          loadFiles('dropbox', sessionId, '', '');
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [loadFiles]);

  useEffect(() => {
    if (!isOpen || !pendingCloudAuth) return;
    setConnectingProvider(null);
    const { provider, sessionId, error: authError } = pendingCloudAuth;
    if (authError) {
      setError(authError);
    } else if (sessionId && provider) {
      setSessions((prev) => ({ ...prev, [provider]: sessionId }));
      setActiveProvider(provider);
      if (provider === 'google') {
        setGoogleStack([{ id: 'root', name: 'My Drive' }]);
        loadFiles('google', sessionId, 'root', '');
      } else {
        setDropboxStack([{ path: '', name: 'Dropbox' }]);
        loadFiles('dropbox', sessionId, '', '');
      }
    }
    onClearPendingCloudAuth?.();
  }, [isOpen, pendingCloudAuth, loadFiles, onClearPendingCloudAuth]);

  const handleConnect = async (provider) => {
    setError('');
    setLastAttemptProvider(provider);

    // If already connected, switch directly to browser
    if (sessions[provider]) {
      setActiveProvider(provider);
      if (provider === 'google') {
        const current = googleStack[googleStack.length - 1];
        loadFiles('google', sessions.google, current.id, searchQuery);
      } else {
        const current = dropboxStack[dropboxStack.length - 1];
        loadFiles('dropbox', sessions.dropbox, current.path, searchQuery);
      }
      return;
    }

    const returnTo = `${window.location.pathname}${window.location.search}`;
    const width = 520;
    const height = 640;
    const left = window.screenX + Math.max(0, (window.outerWidth - width) / 2);
    const top = window.screenY + Math.max(0, (window.outerHeight - height) / 2);

    // Open popup synchronously inside the click gesture so browsers do not block it
    let popup = null;
    try {
      popup = window.open(
        'about:blank',
        `compressor_${provider}_oauth`,
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
      );
    } catch {
      popup = null;
    }

    const popupBlocked = !popup || popup.closed || typeof popup.closed === 'undefined';
    if (!popupBlocked) {
      try {
        popup.document.write(
          `<!doctype html><html><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#fffaf7;color:#334155;"><p style="font-size:14px;">Connecting to ${
            provider === 'google' ? 'Google Drive' : 'Dropbox'
          }...</p></body></html>`
        );
        popup.document.close();
      } catch {
        // Ignore cross-origin/document write restrictions
      }
    }

    setConnectingProvider(provider);
    try {
      const mode = popupBlocked ? 'redirect' : 'popup';
      const res = await fetch(
        `/api/cloud/${provider}/auth-url?mode=${mode}&returnTo=${encodeURIComponent(returnTo)}`
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.authUrl) {
        if (popup && !popup.closed) popup.close();
        const fallbackMsg = !data
          ? `Cloud Import backend returned HTTP ${res.status}. Ensure the Express server (npm run server) is running.`
          : `Unable to start ${provider === 'google' ? 'Google Drive' : 'Dropbox'} OAuth authentication.`;
        const detail =
          data?.redirectUri && data?.code === 'PROVIDER_NOT_CONFIGURED'
            ? ` (Redirect URI: ${data.redirectUri})`
            : '';
        throw new Error((data?.error || fallbackMsg) + detail);
      }

      if (popupBlocked) {
        // Popup was blocked: fall back to full-page OAuth redirect
        window.location.assign(data.authUrl);
        return;
      }

      try {
        popup.location.href = data.authUrl;
        if (popup.closed) {
          throw new Error('Popup closed immediately');
        }
      } catch {
        // Popup navigation blocked or closed immediately: fall back to same-tab redirect
        const redirectRes = await fetch(
          `/api/cloud/${provider}/auth-url?mode=redirect&returnTo=${encodeURIComponent(returnTo)}`
        );
        const redirectData = await redirectRes.json().catch(() => null);
        if (redirectRes.ok && redirectData?.authUrl) {
          window.location.assign(redirectData.authUrl);
          return;
        }
      }
      popupRef.current = popup;

      if (popupPollRef.current) clearInterval(popupPollRef.current);
      popupPollRef.current = setInterval(() => {
        if (popupRef.current && popupRef.current.closed) {
          clearInterval(popupPollRef.current);
          popupPollRef.current = null;
          setConnectingProvider(null);
        }
      }, 400);
    } catch (err) {
      if (popup && !popup.closed) popup.close();
      setConnectingProvider(null);
      setError(err?.message || 'Unable to connect to cloud provider.');
    }
  };

  const handleDisconnect = (provider) => {
    setSessions((prev) => ({ ...prev, [provider]: null }));
    if (activeProvider === provider) {
      setActiveProvider(null);
      setFiles([]);
      setSelectedIds(new Set());
    }
  };

  const openFolder = (item) => {
    if (activeProvider === 'google') {
      const next = [...googleStack, { id: item.id, name: item.name }];
      setGoogleStack(next);
      loadFiles('google', sessions.google, item.id, '');
    } else if (activeProvider === 'dropbox') {
      const next = [...dropboxStack, { path: item.path, name: item.name }];
      setDropboxStack(next);
      loadFiles('dropbox', sessions.dropbox, item.path, '');
    }
  };

  const navigateUp = () => {
    if (activeProvider === 'google' && googleStack.length > 1) {
      const next = googleStack.slice(0, -1);
      setGoogleStack(next);
      loadFiles('google', sessions.google, next[next.length - 1].id, '');
    } else if (activeProvider === 'dropbox' && dropboxStack.length > 1) {
      const next = dropboxStack.slice(0, -1);
      setDropboxStack(next);
      loadFiles('dropbox', sessions.dropbox, next[next.length - 1].path, '');
    }
  };

  const toggleSelect = (item) => {
    if (item.isFolder) {
      openFolder(item);
      return;
    }
    const ext = item.name.includes('.') ? item.name.split('.').pop().toUpperCase() : '';
    if (BLOCKED_EXTS.has(ext)) {
      setError(`${item.name} has an unsupported executable format.`);
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  };

  const handleImportSelected = async () => {
    const selectedItems = files.filter((f) => !f.isFolder && selectedIds.has(f.id));
    if (!selectedItems.length || !activeProvider) return;

    const sessionId = sessions[activeProvider];
    if (!sessionId) {
      setError('Session expired. Please reconnect your account.');
      return;
    }

    setImporting(true);
    setError('');

    try {
      const importedFiles = [];
      for (const item of selectedItems) {
        let res;
        if (activeProvider === 'google') {
          res = await fetch(`/api/cloud/google/download/${encodeURIComponent(item.id)}`, {
            headers: { 'x-cloud-session': sessionId },
          });
        } else {
          res = await fetch('/api/cloud/dropbox/download', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-cloud-session': sessionId,
            },
            body: JSON.stringify({ path: item.path }),
          });
        }

        if (res.status === 401) {
          setSessions((prev) => ({ ...prev, [activeProvider]: null }));
          throw new Error('Your cloud session expired. Please reconnect and try again.');
        }
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Failed to import ${item.name}.`);
        }

        const blob = await res.blob();
        const headerName = res.headers.get('X-File-Name');
        const resolvedName = headerName ? decodeURIComponent(headerName) : item.name;
        const mimeType = blob.type || item.mimeType || 'application/octet-stream';
        importedFiles.push(new File([blob], resolvedName, { type: mimeType }));
      }

      if (importedFiles.length > 0) {
        onImportFiles?.(importedFiles);
        onClose?.();
      }
    } catch (err) {
      setError(err?.message || 'Failed to import selected files.');
    } finally {
      setImporting(false);
    }
  };

  if (!isOpen) return null;

  const currentStack = activeProvider === 'google' ? googleStack : dropboxStack;
  const visibleFiles =
    activeProvider === 'dropbox' && searchQuery.trim()
      ? files.filter((f) => f.name.toLowerCase().includes(searchQuery.trim().toLowerCase()))
      : files;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-import-title"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#FF6D00] to-[#F4511E] px-5 sm:px-6 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="cloud-import-title" className="text-base font-bold truncate">
                Cloud Import
              </h3>
              <p className="text-[11.5px] text-orange-50 truncate">
                Connect Google Drive or Dropbox to import files securely via OAuth 2.0
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
            aria-label="Close cloud import modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Provider Connection Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                id: 'google',
                label: 'Google Drive',
                configured: providerStatus.googleDrive,
                connected: Boolean(sessions.google),
              },
              {
                id: 'dropbox',
                label: 'Dropbox',
                configured: providerStatus.dropbox,
                connected: Boolean(sessions.dropbox),
              },
            ].map((p) => {
              const isConnecting = connectingProvider === p.id;
              const isActive = activeProvider === p.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                    isActive
                      ? 'border-[#F4511E] bg-orange-50/40 dark:bg-orange-950/20'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {p.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                        p.connected
                          ? 'bg-emerald-100 text-emerald-700'
                          : p.configured
                            ? 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {p.connected ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Connected</span>
                        </>
                      ) : statusLoading ? (
                        <span>Checking...</span>
                      ) : p.configured ? (
                        <span>Ready</span>
                      ) : (
                        <span>Setup Needed</span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isConnecting || importing}
                      onClick={() => handleConnect(p.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] hover:brightness-105 text-white text-xs font-semibold px-3 py-2 shadow-xs transition-all disabled:opacity-60 cursor-pointer"
                    >
                      {isConnecting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Connecting...</span>
                        </>
                      ) : p.connected ? (
                        <span>Browse {p.label}</span>
                      ) : (
                        <span>Connect {p.label}</span>
                      )}
                    </button>

                    {p.connected && (
                      <button
                        type="button"
                        onClick={() => handleDisconnect(p.id)}
                        title={`Disconnect ${p.label}`}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:bg-white dark:hover:bg-slate-800 transition-colors"
                        aria-label={`Disconnect ${p.label}`}
                      >
                        <Unplug className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start justify-between gap-2"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-words">{error}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (lastAttemptProvider) {
                    handleConnect(lastAttemptProvider);
                  } else {
                    fetchProviderStatus();
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 px-2.5 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100/50 shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* File Browser (when a provider is connected) */}
          {activeProvider && sessions[activeProvider] && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden">
              {/* Browser Toolbar */}
              <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {currentStack.length > 1 && (
                    <button
                      type="button"
                      onClick={navigateUp}
                      className="p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                      aria-label="Go to parent folder"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
                    {currentStack.map((c) => c.name).join(' / ')}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && activeProvider === 'google') {
                          const cur = googleStack[googleStack.length - 1];
                          loadFiles('google', sessions.google, cur.id, searchQuery);
                        }
                      }}
                      placeholder="Filter files..."
                      className="pl-7 pr-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200 w-32 sm:w-40 focus:outline-none focus:border-[#F4511E]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeProvider === 'google') {
                        loadFiles(
                          'google',
                          sessions.google,
                          googleStack[googleStack.length - 1].id,
                          searchQuery
                        );
                      } else {
                        loadFiles(
                          'dropbox',
                          sessions.dropbox,
                          dropboxStack[dropboxStack.length - 1].path,
                          searchQuery
                        );
                      }
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-500 hover:text-[#F4511E]"
                    aria-label="Refresh cloud files"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* File List */}
              <div className="max-h-[240px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {loadingFiles ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-[#F4511E]" />
                    <span>Loading files...</span>
                  </div>
                ) : visibleFiles.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    No accessible files found in this folder.
                  </div>
                ) : (
                  visibleFiles.map((item) => {
                    const checked = selectedIds.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleSelect(item)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                          checked
                            ? 'bg-orange-50/70 dark:bg-orange-950/20'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.isFolder ? (
                            <Folder className="w-4 h-4 text-[#F4511E] shrink-0" />
                          ) : (
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-[#F4511E] border-[#F4511E] text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                          )}
                          <FileText
                            className={`w-4 h-4 shrink-0 ${
                              item.isFolder ? 'hidden' : 'text-slate-400'
                            }`}
                          />
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                            {item.name}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {item.isFolder
                            ? 'Folder'
                            : item.size != null
                              ? formatBytes(item.size)
                              : 'File'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            Read-only OAuth access • Files are processed locally in your browser
          </span>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2"
            >
              Cancel
            </button>
            {activeProvider && (
              <button
                type="button"
                disabled={selectedIds.size === 0 || importing}
                onClick={handleImportSelected}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#FF6D00] to-[#F4511E] text-white text-xs font-semibold px-4 py-2 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {importing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Importing...</span>
                  </>
                ) : (
                  <span>Import Selected ({selectedIds.size})</span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
