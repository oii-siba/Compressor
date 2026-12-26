import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import JSZip from 'jszip';
import { fileURLToPath } from 'url';
import { ensureMongoConnected, getDbStatus } from '../config/store.js';
import {
  cleanLocalExpiredSessions,
  createQuickDropSessionRecord,
  deleteQuickDropSessionFiles,
  getQuickDropSessionByCode,
  getQuickDropSessionById,
  isMongoSharedStore,
  readQuickDropFileBuffer,
  saveQuickDropSessionRecord,
  saveQuickDropUploadedFiles,
} from '../services/quickdropStore.js';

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

async function expireSession(session, nextStatus = 'expired') {
  if (!session) return;
  session.status = nextStatus;
  await deleteQuickDropSessionFiles(session);
  await saveQuickDropSessionRecord(session);
}

export function cleanExpiredQuickDropSessions() {
  cleanLocalExpiredSessions();
  const now = Date.now();
  for (const [ip, entry] of resolveRateLimits.entries()) {
    if (now >= entry.resetAt) {
      resolveRateLimits.delete(ip);
    }
  }
}

async function generateUniqueCode() {
  for (let i = 0; i < 30; i += 1) {
    const code = String(crypto.randomInt(100000, 1000000));
    const existing = await getQuickDropSessionByCode(code);
    if (!existing || Date.now() >= existing.expiresAt) {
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

function sanitizeDeviceInfo(raw, fallbackLabel = 'Unknown Device') {
  if (!raw || typeof raw !== 'object') return null;
  const allowedTypes = new Set(['laptop', 'desktop', 'smartphone', 'tablet']);
  const rawType = String(raw.type || '').toLowerCase();
  const type = allowedTypes.has(rawType) ? rawType : 'smartphone';
  const label = String(raw.label || fallbackLabel)
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 48);
  const rawName = typeof raw.name === 'string' ? raw.name : '';
  const name = rawName
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 48);
  return {
    type,
    label: label || fallbackLabel,
    name: name || (label && label !== 'Unknown Device' ? `My ${label}` : 'My Device'),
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

async function refreshReceiverPresence(session) {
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
    await saveQuickDropSessionRecord(session);
  }
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeProposedFiles(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList.slice(0, MAX_FILES).map((item, idx) => ({
    fileId: String(idx),
    name: sanitizeFileName(item?.name || `file-${idx + 1}`),
    size: Math.max(0, Number(item?.size) || 0),
    mimeType: String(item?.mimeType || 'application/octet-stream').slice(0, 120),
  }));
}

if (!isVercel) {
  ensureQuickDropDir();
}

const storage = isVercel
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (req, _file, cb) => {
        try {
          const targetSid =
            req.params?.sessionId || req.qdSessionId || crypto.randomBytes(24).toString('base64url');
          req.qdSessionId = targetSid;
          const dir = path.join(QUICKDROP_ROOT, targetSid);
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

async function verifyUploadPreconditions(req, res, next) {
  cleanExpiredQuickDropSessions();
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.headers['x-sender-token'] || req.query.token || '');
  if (!session) {
    return res.status(404).json({ error: 'Transfer session not found.' });
  }
  if (!timingSafeEqualStr(session.senderToken, token)) {
    return res.status(403).json({ error: 'Unauthorized upload request.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired') {
    await expireSession(session, 'expired');
    return res.status(410).json({ error: 'Transfer session has expired.' });
  }
  if (session.status === 'cancelled' || session.status === 'declined') {
    return res.status(409).json({ error: `Cannot send: session was ${session.status}.` });
  }

  const rawIndex = req.headers['x-upload-index'] ?? req.query.fileIndex;
  const rawTotal = req.headers['x-upload-total'] ?? req.query.totalFiles;
  const hasSequence = rawIndex !== undefined && rawIndex !== '';
  const fileIndex = hasSequence ? Number.parseInt(String(rawIndex), 10) : 0;
  const totalFiles =
    rawTotal !== undefined && rawTotal !== '' ? Number.parseInt(String(rawTotal), 10) : 1;

  if (
    !Number.isInteger(fileIndex) ||
    fileIndex < 0 ||
    fileIndex >= MAX_FILES ||
    !Number.isInteger(totalFiles) ||
    totalFiles < 1 ||
    totalFiles > MAX_FILES ||
    fileIndex >= totalFiles
  ) {
    return res.status(400).json({ error: 'Invalid upload sequence metadata.' });
  }

  if (fileIndex === 0) {
    if (session.status !== 'accepted' && session.status !== 'sending') {
      return res.status(409).json({
        error: 'Receiver must accept the transfer request before sending files.',
      });
    }
  } else if (session.status !== 'sending' && session.status !== 'accepted') {
    return res.status(409).json({
      error: 'Receiver must accept the transfer request before sending files.',
    });
  } else if ((session.files?.length || 0) >= MAX_FILES) {
    return res.status(400).json({ error: `Maximum of ${MAX_FILES} files per session reached.` });
  }

  session.status = 'sending';
  await saveQuickDropSessionRecord(session);
  req.qdSession = session;
  req.qdUploadMeta = { fileIndex, totalFiles, isSequential: hasSequence };
  return next();
}

async function requireSharedStorageOnVercel(req, res, next) {
  if (!isVercel) return next();
  await ensureMongoConnected();
  if (!isMongoSharedStore()) {
    const dbStatus = getDbStatus();
    return res.status(503).json({
      error: process.env.MONGODB_URI
        ? 'QuickDrop shared MongoDB storage is currently unreachable. Verify MongoDB Atlas network access and MONGODB_URI.'
        : 'QuickDrop shared MongoDB storage is not configured (missing MONGODB_URI).',
      storageBackend: 'unavailable',
      dbMode: dbStatus.mode,
      detail: dbStatus.detail || null,
    });
  }
  return next();
}

const router = express.Router();

router.get('/capabilities', async (_req, res) => {
  if (isVercel) {
    await ensureMongoConnected();
  }
  const dbStatus = getDbStatus();
  const shared = isMongoSharedStore() || !isVercel;
  const mongoConfigured = Boolean(process.env.MONGODB_URI);
  return res.json({
    available: shared,
    persistentStorage: shared,
    sharedSessionStore: shared,
    mongoConfigured,
    storageBackend: isMongoSharedStore()
      ? 'mongodb'
      : isVercel
        ? 'unavailable'
        : 'node-local-disk',
    environment: isVercel ? 'vercel-serverless' : 'node-express',
    maxFiles: MAX_FILES,
    maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
    ttlSeconds: SESSION_TTL_MS / 1000,
    ...(isVercel && !isMongoSharedStore()
      ? {
          note: mongoConfigured
            ? `MONGODB_URI is set, but MongoDB connection failed (${dbStatus.detail || 'check Atlas IP allowlist 0.0.0.0/0 and credentials'}).`
            : 'MONGODB_URI is not configured in Vercel environment variables.',
        }
      : {}),
  });
});

router.use(requireSharedStorageOnVercel);

router.post('/pair', async (req, res) => {
  try {
    cleanExpiredQuickDropSessions();
    const sessionId = crypto.randomBytes(24).toString('base64url');
    const downloadToken = crypto.randomBytes(24).toString('base64url');
    const senderToken = crypto.randomBytes(24).toString('base64url');
    const code = await generateUniqueCode();
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_MS;
    const oneTime = Boolean(req.body?.oneTime);
    const senderDevice =
      parseDeviceField(req.body?.senderDevice, 'Sender Device') || {
        type: 'laptop',
        label: 'Sender Device',
      };
    const proposedFiles = sanitizeProposedFiles(req.body?.proposedFiles);

    const session = {
      sessionId,
      code,
      downloadToken,
      senderToken,
      createdAt: now,
      expiresAt,
      oneTime,
      status: 'waiting',
      dirPath: path.join(QUICKDROP_ROOT, sessionId),
      senderDevice,
      receiver: null,
      proposedFiles,
      files: [],
      downloadsCount: 0,
    };

    await createQuickDropSessionRecord(session);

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
      proposedFiles: session.proposedFiles,
      files: [],
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Unable to create QuickDrop session.' });
  }
});

router.post('/sessions/:sessionId/request', async (req, res) => {
  cleanExpiredQuickDropSessions();
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.body?.token || req.headers['x-sender-token'] || '');
  if (!session) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  if (!timingSafeEqualStr(session.senderToken, token)) {
    return res.status(403).json({ error: 'Unauthorized transfer request.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired') {
    await expireSession(session, 'expired');
    return res.status(410).json({ error: 'Session has expired.' });
  }
  if (session.status === 'sending') {
    return res.status(409).json({ error: 'A transfer is already in progress.' });
  }
  const proposedFiles = sanitizeProposedFiles(req.body?.proposedFiles);
  if (proposedFiles.length === 0) {
    return res.status(400).json({ error: 'Select at least one file to request transfer.' });
  }
  session.proposedFiles = proposedFiles;
  session.files = [];
  session.oneTime = Boolean(req.body?.oneTime);
  session.status = session.receiver?.connected ? 'request_pending' : 'waiting';
  await saveQuickDropSessionRecord(session);

  return res.json({
    sessionId: session.sessionId,
    status: session.status,
    proposedFiles: session.proposedFiles,
  });
});

router.post('/sessions/:sessionId/ready', async (req, res) => {
  cleanExpiredQuickDropSessions();
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.body?.token || '');
  if (!session || !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Unauthorized request.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired' || session.status === 'cancelled') {
    return res.status(410).json({ error: 'Session is no longer active.' });
  }
  session.proposedFiles = [];
  session.files = [];
  session.status = 'connected';
  if (session.receiver) {
    session.receiver.connected = true;
    session.receiver.lastSeenAt = Date.now();
  }
  await saveQuickDropSessionRecord(session);
  return res.json({
    sessionId: session.sessionId,
    status: session.status,
    proposedFiles: [],
    files: [],
  });
});

router.post('/sessions/:sessionId/respond', async (req, res) => {
  cleanExpiredQuickDropSessions();
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.body?.token || '');
  const decision = String(req.body?.decision || '').toLowerCase();

  if (!session || !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Unauthorized response.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired') {
    await expireSession(session, 'expired');
    return res.status(410).json({ error: 'Session has expired.' });
  }
  if (decision !== 'accept' && decision !== 'decline') {
    return res.status(400).json({ error: 'Decision must be accept or decline.' });
  }
  session.status = decision === 'accept' ? 'accepted' : 'declined';
  await saveQuickDropSessionRecord(session);
  return res.json({
    sessionId: session.sessionId,
    status: session.status,
  });
});

router.post(
  '/sessions/:sessionId/upload',
  verifyUploadPreconditions,
  upload.array('files', MAX_FILES),
  async (req, res) => {
    const session = req.qdSession;
    const { fileIndex, totalFiles } = req.qdUploadMeta || { fileIndex: 0, totalFiles: 1 };
    const uploadedFiles = req.files || [];
    if (uploadedFiles.length === 0) {
      if (fileIndex === 0) {
        session.status = 'accepted';
        await saveQuickDropSessionRecord(session);
      }
      return res.status(400).json({ error: 'No files were uploaded.' });
    }

    const append = fileIndex > 0;
    if (!append && (session.files?.length || 0) > 0) {
      await deleteQuickDropSessionFiles(session);
      session.files = [];
    }

    const existingCount = append ? session.files?.length || 0 : 0;
    if (existingCount + uploadedFiles.length > MAX_FILES) {
      return res.status(400).json({ error: `Maximum of ${MAX_FILES} files per session allowed.` });
    }

    const savedRecords = await saveQuickDropUploadedFiles(session, uploadedFiles, sanitizeFileName, {
      append,
    });
    session.files = append ? [...(session.files || []), ...savedRecords] : savedRecords;

    const isFinal = fileIndex + 1 >= totalFiles;
    session.status = isFinal ? 'transfer_completed' : 'sending';
    await saveQuickDropSessionRecord(session);

    return res.status(200).json({
      sessionId: session.sessionId,
      status: session.status,
      fileIndex,
      totalFiles,
      files: session.files.map(({ fileId, name, size, mimeType, downloaded }) => ({
        fileId,
        name,
        size,
        mimeType,
        downloaded,
      })),
    });
  }
);

router.post('/sessions', upload.array('files', MAX_FILES), async (req, res) => {
  cleanExpiredQuickDropSessions();
  const uploadedFiles = req.files || [];
  if (uploadedFiles.length === 0) {
    return res.status(400).json({ error: 'Please select at least one file to send.' });
  }

  const sessionId = req.qdSessionId || crypto.randomBytes(24).toString('base64url');
  const downloadToken = crypto.randomBytes(24).toString('base64url');
  const senderToken = crypto.randomBytes(24).toString('base64url');
  const code = await generateUniqueCode();
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const oneTime = String(req.body?.oneTime || 'false').toLowerCase() === 'true';
  const senderDevice =
    parseDeviceField(req.body?.senderDevice, 'Sender Device') || {
      type: 'laptop',
      label: 'Sender Device',
    };

  const session = {
    sessionId,
    code,
    downloadToken,
    senderToken,
    createdAt: now,
    expiresAt,
    oneTime,
    status: 'waiting',
    dirPath: req.qdDirPath || path.join(QUICKDROP_ROOT, sessionId),
    senderDevice,
    receiver: null,
    proposedFiles: [],
    files: [],
    downloadsCount: 0,
  };

  session.files = await saveQuickDropUploadedFiles(session, uploadedFiles, sanitizeFileName);
  await createQuickDropSessionRecord(session);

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
    files: session.files.map(({ fileId, name, size, mimeType }) => ({
      fileId,
      name,
      size,
      mimeType,
    })),
  });
});

router.post('/resolve', async (req, res) => {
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
    session = await getQuickDropSessionByCode(rawCode);
  } else if (rawSessionId && rawToken) {
    const candidate = await getQuickDropSessionById(rawSessionId);
    if (candidate && timingSafeEqualStr(candidate.downloadToken, rawToken)) {
      session = candidate;
    }
  } else {
    return res.status(400).json({ error: 'Provide a 6-digit code or valid transfer link.' });
  }

  if (!session) {
    if (isVercel && !isMongoSharedStore()) {
      return res.status(503).json({
        error:
          'QuickDrop cross-device session store is not configured on this serverless deployment (missing MONGODB_URI). Sessions cannot be shared across Vercel instances.',
      });
    }
    return res.status(404).json({ error: 'Transfer session not found or code is invalid.' });
  }

  if (session.status === 'cancelled') {
    return res.status(410).json({ error: 'This transfer was cancelled by the sender.' });
  }

  if ((session.status === 'completed' || session.status === 'receiver_downloaded') && session.oneTime) {
    return res.status(410).json({ error: 'This one-time transfer has already been downloaded.' });
  }

  if (Date.now() >= session.expiresAt || session.status === 'expired') {
    await expireSession(session, 'expired');
    return res.status(410).json({ error: 'This QuickDrop session has expired.' });
  }

  if (session.status === 'waiting') {
    session.status = session.proposedFiles?.length ? 'request_pending' : 'connected';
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
  await saveQuickDropSessionRecord(session);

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
    proposedFiles: session.proposedFiles || [],
    files: (session.files || []).map(({ fileId, name, size, mimeType, downloaded }) => ({
      fileId,
      name,
      size,
      mimeType,
      downloaded,
    })),
  });
});

router.get('/sessions/:sessionId/status', async (req, res) => {
  cleanExpiredQuickDropSessions();
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.query.token || '');

  if (!session) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  if (!timingSafeEqualStr(session.senderToken, token) && !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Unauthorized session status check.' });
  }

  if (
    Date.now() >= session.expiresAt &&
    session.status !== 'completed' &&
    session.status !== 'transfer_completed' &&
    session.status !== 'receiver_downloaded' &&
    session.status !== 'cancelled'
  ) {
    await expireSession(session, 'expired');
  } else {
    await refreshReceiverPresence(session);
  }

  return res.json({
    sessionId: session.sessionId,
    status: session.status,
    expiresAt: session.expiresAt,
    remainingMs: Math.max(0, session.expiresAt - Date.now()),
    downloadsCount: session.downloadsCount,
    senderDevice: session.senderDevice,
    receiver: session.receiver,
    proposedFiles: session.proposedFiles || [],
    files: (session.files || []).map(({ fileId, name, size, mimeType, downloaded }) => ({
      fileId,
      name,
      size,
      mimeType,
      downloaded,
    })),
  });
});

router.post('/sessions/:sessionId/heartbeat', async (req, res) => {
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.body?.token || req.query.token || '');
  if (!session || !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Unauthorized heartbeat.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired' || session.status === 'cancelled') {
    return res.status(410).json({ error: 'Session is no longer active.' });
  }
  if (session.receiver) {
    const updatedDevice = parseDeviceField(req.body?.receiverDevice, session.receiver.label || 'Unknown Device');
    if (updatedDevice) {
      session.receiver.type = updatedDevice.type;
      session.receiver.label = updatedDevice.label;
      session.receiver.name = updatedDevice.name;
    }
    session.receiver.connected = true;
    session.receiver.lastSeenAt = Date.now();
    await saveQuickDropSessionRecord(session);
  }
  return res.json({ ok: true, status: session.status });
});

router.post('/sessions/:sessionId/device', async (req, res) => {
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.body?.token || req.headers['x-sender-token'] || '');
  if (!session || !timingSafeEqualStr(session.senderToken, token)) {
    return res.status(403).json({ error: 'Unauthorized device update.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired' || session.status === 'cancelled') {
    return res.status(410).json({ error: 'Session is no longer active.' });
  }
  const updatedSender = parseDeviceField(req.body?.senderDevice, session.senderDevice?.label || 'Unknown Device');
  if (updatedSender) {
    session.senderDevice = updatedSender;
    await saveQuickDropSessionRecord(session);
  }
  return res.json({ ok: true, senderDevice: session.senderDevice });
});

router.post('/sessions/:sessionId/disconnect', async (req, res) => {
  const session = await getQuickDropSessionById(req.params.sessionId);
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
  await saveQuickDropSessionRecord(session);
  return res.json({ ok: true, status: session.status });
});

router.get('/sessions/:sessionId/files/:fileId', async (req, res) => {
  cleanExpiredQuickDropSessions();
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.query.token || '');

  if (!session || !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Invalid or unauthorized transfer link.' });
  }
  if (session.status === 'cancelled') {
    return res.status(410).json({ error: 'Transfer was cancelled.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired') {
    await expireSession(session, 'expired');
    return res.status(410).json({ error: 'Transfer session has expired.' });
  }
  if ((session.status === 'completed' || session.status === 'receiver_downloaded') && session.oneTime) {
    return res.status(410).json({ error: 'This one-time transfer has already been consumed.' });
  }

  const fileEntry = (session.files || []).find((f) => f.fileId === req.params.fileId);
  const buffer = fileEntry ? await readQuickDropFileBuffer(session, fileEntry) : null;
  if (!fileEntry || !buffer) {
    return res.status(404).json({ error: 'File no longer available in this transfer session.' });
  }

  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileEntry.name)}"`);
  res.setHeader('Content-Type', fileEntry.mimeType || 'application/octet-stream');
  res.send(buffer);

  fileEntry.downloaded = true;
  session.downloadsCount = (session.downloadsCount || 0) + 1;
  const allDone = session.files.every((f) => f.downloaded);
  if (session.oneTime && allDone) {
    await expireSession(session, 'receiver_downloaded');
  } else if (allDone) {
    session.status = 'receiver_downloaded';
    await saveQuickDropSessionRecord(session);
  } else {
    await saveQuickDropSessionRecord(session);
  }
  return undefined;
});

router.get('/sessions/:sessionId/zip', async (req, res) => {
  cleanExpiredQuickDropSessions();
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.query.token || '');

  if (!session || !timingSafeEqualStr(session.downloadToken, token)) {
    return res.status(403).json({ error: 'Invalid or unauthorized transfer link.' });
  }
  if (session.status === 'cancelled') {
    return res.status(410).json({ error: 'Transfer was cancelled.' });
  }
  if (Date.now() >= session.expiresAt || session.status === 'expired') {
    await expireSession(session, 'expired');
    return res.status(410).json({ error: 'Transfer session has expired.' });
  }
  if ((session.status === 'completed' || session.status === 'receiver_downloaded') && session.oneTime) {
    return res.status(410).json({ error: 'This one-time transfer has already been consumed.' });
  }

  try {
    const zip = new JSZip();
    for (const f of session.files || []) {
      const buf = await readQuickDropFileBuffer(session, f);
      if (buf) {
        zip.file(f.name, buf);
      }
    }
    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    res.setHeader('Content-Disposition', 'attachment; filename="QuickDrop-Files.zip"');
    res.setHeader('Content-Type', 'application/zip');
    res.send(zipBuffer);

    (session.files || []).forEach((f) => {
      f.downloaded = true;
    });
    session.downloadsCount = (session.downloadsCount || 0) + 1;
    if (session.oneTime) {
      await expireSession(session, 'receiver_downloaded');
    } else {
      session.status = 'receiver_downloaded';
      await saveQuickDropSessionRecord(session);
    }
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'Failed to bundle ZIP archive.' });
    }
  }
  return undefined;
});

router.delete('/sessions/:sessionId', async (req, res) => {
  const session = await getQuickDropSessionById(req.params.sessionId);
  const token = String(req.query.token || req.headers['x-sender-token'] || '');
  if (!session) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  if (!timingSafeEqualStr(session.senderToken, token)) {
    return res.status(403).json({ error: 'Unauthorized cancellation.' });
  }
  await expireSession(session, 'cancelled');
  return res.json({ cancelled: true, sessionId: session.sessionId });
});

export default router;
