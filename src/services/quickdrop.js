// In-memory handoff for passing processed files from Compressor/Converter into QuickDrop
let pendingQuickDropTransferFiles = [];

const DEVICE_NAME_STORAGE_KEY = 'quickdrop_device_name_v1';

export function getSavedDeviceName() {
  if (typeof localStorage === 'undefined') return '';
  try {
    return String(localStorage.getItem(DEVICE_NAME_STORAGE_KEY) || '')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, 48);
  } catch {
    return '';
  }
}

export function setSavedDeviceName(name = '') {
  const cleaned = String(name || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 48);
  if (typeof localStorage !== 'undefined') {
    try {
      if (cleaned) {
        localStorage.setItem(DEVICE_NAME_STORAGE_KEY, cleaned);
      } else {
        localStorage.removeItem(DEVICE_NAME_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }
  return cleaned;
}

function buildDevicePayload(type, label, customName) {
  const defaultName = label && label !== 'Unknown Device' ? `My ${label}` : 'My Device';
  return {
    type,
    label,
    name: customName || defaultName,
  };
}

export function detectDeviceInfo(env) {
  const nav = env?.navigator ?? (typeof navigator !== 'undefined' ? navigator : null);
  const win = env?.window ?? (typeof window !== 'undefined' ? window : null);
  const customName = env ? String(env.customName || '').trim().slice(0, 48) : getSavedDeviceName();

  if (!nav) {
    return buildDevicePayload('laptop', 'Unknown Device', customName);
  }

  const ua = String(nav.userAgent || '');
  const uaData = nav.userAgentData || null;
  const platformHint = String(uaData?.platform || '').toLowerCase();
  const maxTouchPoints = Number(nav.maxTouchPoints || 0);
  const isCoarsePointer = Boolean(win?.matchMedia?.('(pointer: coarse)')?.matches);
  const isTouch = maxTouchPoints > 0 || isCoarsePointer;
  const width = Number(win?.innerWidth || 1280);

  // 1. Apple mobile/tablet first (must run before Android/Mac checks; iPadOS 13+ may report Macintosh)
  if (/iPhone/i.test(ua)) {
    return buildDevicePayload('smartphone', 'iPhone', customName);
  }
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && isTouch) || (platformHint === 'macos' && isTouch)) {
    return buildDevicePayload('tablet', 'iPad', customName);
  }

  // 2. Android Phone vs Android Tablet
  if (/Android/i.test(ua) || platformHint === 'android') {
    const isAndroidPhone =
      uaData?.mobile === true ||
      /Mobile/i.test(ua) ||
      (uaData?.mobile !== false && width < 768);
    if (isAndroidPhone) {
      return buildDevicePayload('smartphone', 'Android Phone', customName);
    }
    return buildDevicePayload('tablet', 'Android Tablet', customName);
  }

  // 3. Other mobile phones
  if (/Mobile|Windows Phone/i.test(ua) || uaData?.mobile === true) {
    return buildDevicePayload('smartphone', 'Mobile Phone', customName);
  }

  // 4. macOS / MacBook
  if (/Macintosh|Mac OS X/i.test(ua) || platformHint === 'macos') {
    return buildDevicePayload(
      width >= 1600 ? 'desktop' : 'laptop',
      width >= 1600 ? 'Mac Desktop' : 'MacBook',
      customName
    );
  }

  // 5. Windows Desktop / Laptop
  if (/Windows/i.test(ua) || platformHint === 'windows') {
    return buildDevicePayload(
      width >= 1440 ? 'desktop' : 'laptop',
      width >= 1440 ? 'Windows Desktop' : 'Windows Laptop',
      customName
    );
  }

  // 6. Linux Desktop / Laptop
  if (/Linux|X11|CrOS/i.test(ua) || platformHint === 'linux' || platformHint === 'chrome os') {
    return buildDevicePayload(
      width >= 1440 ? 'desktop' : 'laptop',
      width >= 1440 ? 'Linux Desktop' : 'Linux Laptop',
      customName
    );
  }

  return buildDevicePayload(width >= 1440 ? 'desktop' : 'laptop', 'Unknown Device', customName);
}

export function setPendingQuickDropFiles(files = []) {
  pendingQuickDropTransferFiles = Array.isArray(files) ? files.filter(Boolean) : [];
}

export function consumePendingQuickDropFiles() {
  const files = pendingQuickDropTransferFiles;
  pendingQuickDropTransferFiles = [];
  return files;
}

export async function getQuickDropCapabilities() {
  const res = await fetch('/api/quickdrop/capabilities');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Unable to check QuickDrop server (${res.status})`);
  }
  return data;
}

export async function createQuickDropPairingSession({ proposedFiles = [], oneTime = false } = {}) {
  const res = await fetch('/api/quickdrop/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      oneTime: Boolean(oneTime),
      senderDevice: detectDeviceInfo(),
      proposedFiles: proposedFiles.map((f) => ({
        name: f.name || 'file',
        size: f.size || 0,
        mimeType: f.type || f.mimeType || 'application/octet-stream',
      })),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Unable to create QuickDrop session (${res.status})`);
  }
  return data;
}

export async function requestQuickDropTransfer(sessionId, senderToken, proposedFiles = [], oneTime = false) {
  const res = await fetch(`/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: senderToken,
      oneTime: Boolean(oneTime),
      proposedFiles: proposedFiles.map((f) => ({
        name: f.name || 'file',
        size: f.size || 0,
        mimeType: f.type || f.mimeType || 'application/octet-stream',
      })),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Unable to send transfer request (${res.status})`);
  }
  return data;
}

export async function markQuickDropReceiverReady(sessionId, token) {
  const res = await fetch(`/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/ready`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Unable to reset receiver state (${res.status})`);
  }
  return data;
}

export async function respondToQuickDropRequest(sessionId, token, decision) {
  const res = await fetch(`/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/respond`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, decision }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Unable to ${decision} request (${res.status})`);
  }
  return data;
}

function uploadSingleQuickDropFile({
  sessionId,
  senderToken,
  file,
  fileIndex,
  totalFiles,
  onFileProgress,
  signal,
}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/upload`);
    xhr.setRequestHeader('x-sender-token', senderToken);
    xhr.setRequestHeader('x-upload-index', String(fileIndex));
    xhr.setRequestHeader('x-upload-total', String(totalFiles));

    const formData = new FormData();
    formData.append('files', file, file.name || 'file');

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore abort error
      }
      reject(new DOMException('Upload cancelled by user.', 'AbortError'));
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onFileProgress === 'function') {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onFileProgress(pct);
      }
    };

    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        if (typeof onFileProgress === 'function') onFileProgress(100);
        resolve(data);
      } else if (xhr.status === 413) {
        reject(new Error(`"${file.name || 'File'}" exceeds the 4.5 MB serverless request limit.`));
      } else {
        reject(new Error(data.error || `Upload failed for "${file.name || 'file'}" (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(
        new Error(
          `Network error while uploading "${file.name || 'file'}". Check your connection and retry.`
        )
      );
    };

    xhr.send(formData);
  });
}

export async function uploadQuickDropFiles({
  sessionId,
  senderToken,
  files,
  startIndex = 0,
  onProgress,
  onFileProgress,
  signal,
}) {
  const list = Array.isArray(files) ? files : [];
  if (list.length === 0) {
    throw new Error('No files selected to upload.');
  }

  const totalBytes = list.reduce((sum, f) => sum + Math.max(1, f.size || 0), 0);
  let completedBytes = 0;
  for (let i = 0; i < startIndex && i < list.length; i += 1) {
    completedBytes += Math.max(1, list[i].size || 0);
  }

  let lastResult = null;
  for (let i = startIndex; i < list.length; i += 1) {
    if (signal?.aborted) {
      throw new DOMException('Upload cancelled by user.', 'AbortError');
    }

    const file = list[i];
    const fileSize = Math.max(1, file.size || 0);
    onFileProgress?.({
      index: i,
      total: list.length,
      progress: 0,
      status: 'uploading',
    });

    try {
      lastResult = await uploadSingleQuickDropFile({
        sessionId,
        senderToken,
        file,
        fileIndex: i,
        totalFiles: list.length,
        signal,
        onFileProgress: (filePct) => {
          onFileProgress?.({
            index: i,
            total: list.length,
            progress: filePct,
            status: filePct >= 100 ? 'uploaded' : 'uploading',
          });
          if (typeof onProgress === 'function') {
            const loadedBytes = completedBytes + (filePct / 100) * fileSize;
            const isFinalComplete = i + 1 === list.length && filePct >= 100;
            const overallPct = isFinalComplete
              ? 100
              : Math.min(99, Math.round((loadedBytes / totalBytes) * 100));
            onProgress(overallPct);
          }
        },
      });
      completedBytes += fileSize;
      onFileProgress?.({
        index: i,
        total: list.length,
        progress: 100,
        status: 'uploaded',
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        onFileProgress?.({
          index: i,
          total: list.length,
          progress: 0,
          status: 'failed',
          error: err?.message || 'Upload failed',
        });
        err.failedIndex = i;
      }
      throw err;
    }
  }

  if (typeof onProgress === 'function') onProgress(100);
  return lastResult;
}

export function createQuickDropSession({ files, oneTime = false, onProgress, signal }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/quickdrop/sessions');

    const formData = new FormData();
    formData.append('oneTime', String(Boolean(oneTime)));
    formData.append('senderDevice', JSON.stringify(detectDeviceInfo()));
    files.forEach((file) => {
      formData.append('files', file, file.name || 'file');
    });

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore abort error
      }
      reject(new DOMException('Upload cancelled by user.', 'AbortError'));
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        if (typeof onProgress === 'function') onProgress(100);
        resolve(data);
      } else {
        reject(new Error(data.error || `Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(new Error('Network error while uploading files. Ensure the backend server is running.'));
    };

    xhr.send(formData);
  });
}

export async function resolveQuickDropSession({ code, sessionId, token }) {
  const endpoint = '/api/quickdrop/resolve';
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        code,
        sessionId,
        token,
        receiverDevice: detectDeviceInfo(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (import.meta.env.DEV) {
        console.warn('[QuickDrop] resolve failed:', {
          endpoint,
          status: res.status,
          error: data.error || res.statusText,
        });
      }
      if (res.status === 503) {
        throw new Error(
          data.error ||
            'QuickDrop cross-device storage is unavailable on this serverless deployment.'
        );
      }
      if (res.status === 429) {
        throw new Error(data.error || 'Too many pairing attempts. Please wait and try again.');
      }
      if (res.status === 410) {
        throw new Error(data.error || 'This QuickDrop session has expired or was cancelled.');
      }
      if (res.status === 404) {
        throw new Error(data.error || 'Session not found. Check the 6-digit code or link.');
      }
      throw new Error(data.error || `Unable to connect (${res.status})`);
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Connection timed out while contacting QuickDrop server.');
    }
    throw err;
  } finally {
    clearTimeout(timerId);
  }
}

export async function sendQuickDropHeartbeat(sessionId, token, receiverDevice) {
  if (!sessionId || !token) return;
  await fetch(`/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/heartbeat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token,
      ...(receiverDevice ? { receiverDevice } : {}),
    }),
  }).catch(() => {});
}

export async function updateQuickDropSenderDevice(sessionId, senderToken, senderDevice) {
  if (!sessionId || !senderToken || !senderDevice) return;
  await fetch(`/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/device`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: senderToken, senderDevice }),
  }).catch(() => {});
}

export function disconnectQuickDropReceiver(sessionId, token) {
  if (!sessionId || !token) return;
  fetch(`/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/disconnect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
    keepalive: true,
  }).catch(() => {});
}

export async function getQuickDropStatus(sessionId, token) {
  const params = new URLSearchParams({ token });
  const res = await fetch(`/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/status?${params}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Status check failed (${res.status})`);
  }
  return data;
}

export async function cancelQuickDropSession(sessionId, senderToken) {
  const params = new URLSearchParams({ token: senderToken });
  const res = await fetch(`/api/quickdrop/sessions/${encodeURIComponent(sessionId)}?${params}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Cancel failed (${res.status})`);
  }
  return data;
}

export function getQuickDropFileUrl(sessionId, fileId, token) {
  const params = new URLSearchParams({ token });
  return `/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/files/${encodeURIComponent(fileId)}?${params}`;
}

export function getQuickDropZipUrl(sessionId, token) {
  const params = new URLSearchParams({ token });
  return `/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/zip?${params}`;
}

export function buildQuickDropShareUrl(sessionId, token) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const params = new URLSearchParams({ session: sessionId, token });
  return `${origin}/quickdrop?${params.toString()}`;
}

export function parseQuickDropInput(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  const digits = trimmed.replace(/[\s-]/g, '');
  if (/^\d{6}$/.test(digits)) {
    return { code: digits };
  }

  try {
    const url = new URL(trimmed);
    const sessionId = url.searchParams.get('session');
    const token = url.searchParams.get('token');
    if (sessionId && token) {
      return { sessionId, token };
    }
  } catch {
    // Not a full URL
  }
  return null;
}
