import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import JSZip from 'jszip';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isVercel = Boolean(process.env.VERCEL);

const QUICKDROP_ROOT = isVercel
  ? path.join('/tmp', 'compressor-quickdrop')
  : path.resolve(__dirname, '../uploads/quickdrop');

const SESSION_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_FILES = 10;
const MAX_FILE_SIZE_BYTES = isVercel ? 4 * 1024 * 1024 : 25 * 1024 * 1024;
const BLOCKED_EXTS = new Set([
  'EXE',
  'BAT',
  'CMD',
  'SH',
  'MSI',
  'DLL',
  'COM',
  'PS1',
  'SCR',
  'VBS',
]);

// In-memory session registry & rate-limit buckets
const sessions = new Map();
const codeIndex = new Map();
const resolveRateLimits = new Map();

function ensureQuickDropDir(dirPath = QUICKDROP_ROOT) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function sanitizeFileName(name) {
  const base = path.basename(String(name || 'file')).replace(/[\\/#?%*:|"<>]/g, '_').trim();
  return base.slice(0, 160) || 'file';
}

function getExt(name) {
  const parts = String(name || '').split('.');
  return parts.length > 1 ? parts.pop().toUpperCase() : '';
}

function removeSessionFiles(session) {
  if (!session?.dirPath) return;
  try {
    if (fs.existsSync(session.dirPath)) {
      fs.rmSync(session.dirPath, { recursive: true, force: true });
    }
  } catch {
    // Ignore cleanup errors
  }
}

function expireSession(session, nextStatus = 'expired') {
  if (!session) return;
  session.status = nextStatus;
  if (session.code) {
    codeIndex.delete(session.code);
  }
  removeSessionFiles(session);
}

export function cleanExpiredQuickDropSessions() {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now >= session.expiresAt && session.status !== 'completed' && session.status !== 'cancelled') {
      expireSession(session, 'expired');
    }
    // Purge metadata 15 minutes after expiry/completion
    if (now >= session.expiresAt + 15 * 60 * 1000) {
      removeSessionFiles(session);
      if (session.code) codeIndex.delete(session.code);
      sessions.delete(id);
    }
  }
  for (const [ip, entry] of resolveRateLimits.entries()) {
    if (now >= entry.resetAt) {
      resolveRateLimits.delete(ip);
    }
  }
}

function generateUniqueCode() {
  for (let i = 0; i < 30; i += 1) {
    const code = String(crypto.randomInt(100000, 1000000));
    const existingId = codeIndex.get(code);
    if (!existingId) return code;
    const existing = sessions.get(existingId);
    if (!existing || Date.now() >= existing.expiresAt) {
      codeIndex.delete(code);
      return code;
    }
  }
  return String(crypto.randomInt(100000, 1000000));
}

function checkRateLimit(req) {
  const ip =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown';
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxAttempts = 15;
  let entry = resolveRateLimits.get(ip);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
  }
  entry.count += 1;
  resolveRateLimits.set(ip, entry);
  return {
    allowed: entry.count <= maxAttempts,
    retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

function sanitizeDeviceInfo(raw, fallbackLabel = 'Connected Device') {
  if (!raw || typeof raw !== 'object') return null;
  const allowedTypes = new Set(['laptop', 'desktop', 'smartphone', 'tablet']);
  const rawType = String(raw.type || '').toLowerCase();
  const type = allowedTypes.has(rawType) ? rawType : 'smartphone';
  const label = String(raw.label || fallbackLabel)
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 48);
  return {
    type,
    label: label || fallbackLabel,
  };
}

function parseDeviceField(val, fallbackLabel) {
  if (!val) return null;
  if (typeof val === 'object') return sanitizeDeviceInfo(val, fallbackLabel);
  try {
    return sanitizeDeviceInfo(JSON.parse(String(val)), fallbackLabel);
  } catch {
    return null;
  }
}

function refreshReceiverPresence(session) {
  if (!session?.receiver) return;
  const STALE_MS = 12000;
  if (
    session.receiver.connected &&
    Date.now() - session.receiver.lastSeenAt > STALE_MS &&
    session.status === 'connected'
  ) {
    session.receiver.connected = false;
    session.receiver.disconnectedAt = Date.now();
    session.status = 'waiting';
  }
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

ensureQuickDropDir();

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    try {
      if (!req.qdSessionId) {
        req.qdSessionId = crypto.randomBytes(24).toString('base64url');
      }
      const dir = path.join(QUICKDROP_ROOT, req.qdSessionId);
      ensureQuickDropDir(dir);
      req.qdDirPath = dir;
      cb(null, dir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (_req, file, cb) => {
    const safe = sanitizeFileName(file.originalname);
    const fileId = crypto.randomBytes(8).toString('hex');
    cb(null, `${fileId}__${safe}`);
  },
});

const upload = multer({
  storage,
  limits: {
    files: MAX_FILES,
    fileSize: MAX_FILE_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const ext = getExt(file.originalname);
    if (BLOCKED_EXTS.has(ext)) {
      cb(new Error(`Blocked dangerous file type: .${ext}`));
      return;
    }
    cb(null, true);
  },
});

const router = express.Router();

router.get('/capabilities', (_req, res) => {
  res.json({
    available: true,
    persistentStorage: !isVercel,
    environment: isVercel ? 'vercel-serverless' : 'node-express',
    maxFiles: MAX_FILES,
    maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
    ttlSeconds: SESSION_TTL_MS / 1000,
    note: isVercel
      ? 'Running on serverless /tmp storage (4 MB limit; cross-device transfer requires persistent Node storage or external object storage such as Vercel Blob / Firebase Storage Blaze).'
      : 'Running on Express temporary transfer storage.',
  });
});

router.post('/sessions', upload.array('files', MAX_FILES), (req, res) => {
  cleanExpiredQuickDropSessions();
  const uploadedFiles = req.files || [];
  if (uploadedFiles.length === 0) {
    return res.status(400).json({ error: 'Please select at least one file to send.' });
  }

  const sessionId = req.qdSessionId || crypto.randomBytes(24).toString('base64url');
  const downloadToken = crypto.randomBytes(24).toString('base64url');
  const senderToken = crypto.randomBytes(24).toString('base64url');
  const code = generateUniqueCode();
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const oneTime = String(req.body?.oneTime || 'false').toLowerCase() === 'true';
  const senderDevice =
    parseDeviceField(req.body?.senderDevice, 'Sender Device') || {
      type: 'laptop',
      label: 'Sender Device',
    };

  const files = uploadedFiles.map((f) => {
    const [fileId] = f.filename.split('__');
    const safeName = sanitizeFileName(f.originalname);
    return {
      fileId,
      name: safeName,
      size: f.size,
      mimeType: f.mimetype || 'application/octet-stream',
      storedPath: f.path,
      downloaded: false,
    };
  });

  const session = {
    sessionId,
    code,
    downloadToken,
    senderToken,
    createdAt: now,
    expiresAt,
    oneTime,
    status: 'waiting', // waiting | connected | downloading | completed | expired | cancelled
    dirPath: req.qdDirPath || path.join(QUICKDROP_ROOT, sessionId),
    senderDevice,
    receiver: null,
    files,
    downloadsCount: 0,
  };

  sessions.set(sessionId, session);
  codeIndex.set(code, sessionId);

  return res.status(201).json({
    sessionId,
    code,
    downloadToken,
    senderToken,
    expiresAt,
    ttlSeconds: SESSION_TTL_MS / 1000,
    oneTime,
    status: session.status,
    senderDevice: session.senderDevice,
    receiver: null,
    files: files.map(({ fileId, name, size, mimeType }) => ({
      fileId,
      name,
      size,
      mimeType,
    })),
  });
});

router.post('/resolve', (req, res) => {
  cleanExpiredQuickDropSessions();
  const rl = checkRateLimit(req);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return res.status(429).json({
      error: `Too many pairing attempts. Please wait ${rl.retryAfterSec}s and try again.`,
    });
  }

  const rawCode = String(req.body?.code || '').replace(/\D/g, '');
  const rawSessionId = String(req.body?.sessionId || '').trim();
  const rawToken = String(req.body?.token || '').trim();

  let session = null;
  if (rawCode) {
    if (rawCode.length !== 6) {
      return res.status(400).json({ error: 'Please enter a valid 6-digit QuickDrop code.' });
    }
    const sid = codeIndex.get(rawCode);
    if (sid) session = sessions.get(sid) || null;
  } else if (rawSessionId && rawToken) {
    const candidate = sessions.get(rawSessionId);
    if (candidate && timingSafeEqualStr(candidate.downloadToken, rawToken)) {
      session = candidate;
    }
  } else {
    return res.status(400).json({ error: 'Provide a 6-digit code or valid transfer link.' });
  }

  if (!session) {
    return res.status(404).json({ error: 'Transfer session not found or code is invalid.' });
  }

  if (session.status === 'cancelled') {
    return res.status(410).json({ error: 'This transfer was cancelled by the sender.' });
  }

  if (session.status === 'completed' && session.oneTime) {
    return res.status(410).json({ error: 'This one-time transfer has already been downloaded.' });
  }

  if (Date.now() >= session.expiresAt || session.status === 'expired') {
    expireSession(session, 'expired');
    return res.status(410).json({ error: 'This QuickDrop session has expired.' });
  }

  if (session.status === 'waiting') {
    session.status = 'connected';
  }

  const receiverDevice =
    parseDeviceField(req.body?.receiverDevice, 'Connected Device') || {
      type: 'smartphone',
      label: 'Connected Device',
    };
  session.receiver = {
    ...receiverDevice,
    connected: true,
    connectedAt: session.receiver?.connectedAt || Date.now(),
    lastSeenAt: Date.now(),
  };

  return res.json({
    sessionId: session.sessionId,
    code: session.code,
    downloadToken: session.downloadToken,
    status: session.status,
    expiresAt: session.expiresAt,
    remainingMs: Math.max(0, session.expiresAt - Date.now()),
    oneTime: session.oneTime,
    senderDevice: session.senderDevice,
    receiver: session.receiver,
    files: session.files.map(({ fileId, name, size, mimeType, downloaded }) => ({
      fileId,
      name,
      size,
      mimeType,
      downloaded,
    })),
  });
});

router.get('/sessions/:sessionId/status', (req, res) => {
  cleanExpiredQuickDropSessions();
  const session = sessions.get(req.params.sessionId);
  const token = String(req.query.token || '');

  if (!session) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  if (!timingSafeEqualStr(session.senderToken, token) && !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Unauthorized session status check.' });
  }

  if (Date.now() >= session.expiresAt && session.status !== 'completed' && session.status !== 'cancelled') {
    expireSession(session, 'expired');
  } else {
    refreshReceiverPresence(session);
  }

  return res.json({
    sessionId: session.sessionId,
    status: session.status,
    expiresAt: session.expiresAt,
    remainingMs: Math.max(0, session.expiresAt - Date.now()),
    downloadsCount: session.downloadsCount,
    senderDevice: session.senderDevice,
    receiver: session.receiver,
    files: session.files.map(({ fileId, name, size, mimeType, downloaded }) => ({
      fileId,
      name,
      size,
      mimeType,
      downloaded,
    })),
  });
});

router.post('/sessions/:sessionId/heartbeat', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  const token = String(req.body?.token || req.query.token || '');
  if (!session || !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Unauthorized heartbeat.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired' || session.status === 'cancelled') {
    return res.status(410).json({ error: 'Session is no longer active.' });
  }
  if (session.receiver) {
    session.receiver.connected = true;
    session.receiver.lastSeenAt = Date.now();
  }
  return res.json({ ok: true, status: session.status });
});

router.post('/sessions/:sessionId/disconnect', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  const token = String(req.body?.token || req.query.token || '');
  if (!session || !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Unauthorized disconnect.' });
  }
  if (session.receiver) {
    session.receiver.connected = false;
    session.receiver.disconnectedAt = Date.now();
  }
  if (session.status === 'connected' || session.status === 'downloading') {
    session.status = 'waiting';
  }
  return res.json({ ok: true, status: session.status });
});

router.get('/sessions/:sessionId/files/:fileId', (req, res) => {
  cleanExpiredQuickDropSessions();
  const session = sessions.get(req.params.sessionId);
  const token = String(req.query.token || '');

  if (!session || !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Invalid or unauthorized transfer link.' });
  }
  if (session.status === 'cancelled') {
    return res.status(410).json({ error: 'Transfer was cancelled.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired') {
    expireSession(session, 'expired');
    return res.status(410).json({ error: 'Transfer session has expired.' });
  }
  if (session.status === 'completed' && session.oneTime) {
    return res.status(410).json({ error: 'This one-time transfer has already been consumed.' });
  }

  const fileEntry = session.files.find((f) => f.fileId === req.params.fileId);
  if (!fileEntry || !fs.existsSync(fileEntry.storedPath)) {
    return res.status(404).json({ error: 'File no longer available in this transfer session.' });
  }

  session.status = 'downloading';
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileEntry.name)}"`);
  res.setHeader('Content-Type', fileEntry.mimeType || 'application/octet-stream');

  const stream = fs.createReadStream(fileEntry.storedPath);
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).json({ error: 'Failed to stream file.' });
  });
  res.on('finish', () => {
    fileEntry.downloaded = true;
    session.downloadsCount += 1;
    const allDone = session.files.every((f) => f.downloaded);
    if (session.oneTime && allDone) {
      expireSession(session, 'completed');
    } else if (allDone) {
      session.status = 'completed';
    }
  });
  return stream.pipe(res);
});

router.get('/sessions/:sessionId/zip', async (req, res) => {
  cleanExpiredQuickDropSessions();
  const session = sessions.get(req.params.sessionId);
  const token = String(req.query.token || '');

  if (!session || !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Invalid or unauthorized transfer link.' });
  }
  if (session.status === 'cancelled') {
    return res.status(410).json({ error: 'Transfer was cancelled.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired') {
    expireSession(session, 'expired');
    return res.status(410).json({ error: 'Transfer session has expired.' });
  }
  if (session.status === 'completed' && session.oneTime) {
    return res.status(410).json({ error: 'This one-time transfer has already been consumed.' });
  }

  try {
    session.status = 'downloading';
    const zip = new JSZip();
    for (const f of session.files) {
      if (fs.existsSync(f.storedPath)) {
        zip.file(f.name, fs.readFileSync(f.storedPath));
      }
    }
    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    res.setHeader('Content-Disposition', 'attachment; filename="QuickDrop-Files.zip"');
    res.setHeader('Content-Type', 'application/zip');
    res.send(zipBuffer);

    session.files.forEach((f) => {
      f.downloaded = true;
    });
    session.downloadsCount += 1;
    if (session.oneTime) {
      expireSession(session, 'completed');
    } else {
      session.status = 'completed';
    }
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'Failed to bundle ZIP archive.' });
    }
  }
});

router.delete('/sessions/:sessionId', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  const token = String(req.query.token || req.headers['x-sender-token'] || '');
  if (!session) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  if (!timingSafeEqualStr(session.senderToken, token)) {
    return res.status(403).json({ error: 'Unauthorized cancellation.' });
  }
  expireSession(session, 'cancelled');
  return res.json({ cancelled: true, sessionId: session.sessionId });
});

export default router;
