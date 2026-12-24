// In-memory handoff for passing processed files from Compressor/Converter into QuickDrop
let pendingQuickDropTransferFiles = [];

export function detectDeviceInfo() {
  if (typeof navigator === 'undefined') {
    return { type: 'laptop', label: 'Sender Device' };
  }
  const ua = navigator.userAgent || '';
  const isTouch =
    typeof window !== 'undefined' &&
    (navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)')?.matches);
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;

  if (/iPhone/i.test(ua)) {
    return { type: 'smartphone', label: 'iPhone' };
  }
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && isTouch)) {
    return { type: 'tablet', label: 'iPad' };
  }
  if (/Android/i.test(ua)) {
    if (/Mobile/i.test(ua) || width < 768) {
      return { type: 'smartphone', label: 'Android Phone' };
    }
    return { type: 'tablet', label: 'Android Tablet' };
  }
  if (/Mobile/i.test(ua)) {
    return { type: 'smartphone', label: 'Mobile Phone' };
  }
  if (/Macintosh|Mac OS X/i.test(ua)) {
    return { type: 'laptop', label: 'Mac' };
  }
  if (/Windows/i.test(ua)) {
    return { type: width >= 1440 ? 'desktop' : 'laptop', label: width >= 1440 ? 'Windows PC' : 'Windows Laptop' };
  }
  if (/Linux/i.test(ua)) {
    return { type: width >= 1440 ? 'desktop' : 'laptop', label: 'Linux PC' };
  }
  return { type: width >= 1440 ? 'desktop' : 'laptop', label: 'Desktop Browser' };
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

export function uploadQuickDropFiles({ sessionId, senderToken, files, onProgress, signal }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/upload`);
    xhr.setRequestHeader('x-sender-token', senderToken);

    const formData = new FormData();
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
  const res = await fetch('/api/quickdrop/resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      sessionId,
      token,
      receiverDevice: detectDeviceInfo(),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Unable to connect (${res.status})`);
  }
  return data;
}

export async function sendQuickDropHeartbeat(sessionId, token) {
  if (!sessionId || !token) return;
  await fetch(`/api/quickdrop/sessions/${encodeURIComponent(sessionId)}/heartbeat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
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
