import crypto from 'crypto';
import fs from 'fs';
import mongoose from 'mongoose';

const quickDropSessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    code: { type: String, required: true, index: true },
    downloadToken: { type: String, required: true },
    senderToken: { type: String, required: true },
    createdAt: { type: Number, required: true },
    expiresAt: { type: Number, required: true },
    expiresAtDate: { type: Date, required: true, index: { expires: 900 } },
    oneTime: { type: Boolean, default: false },
    status: { type: String, default: 'waiting' },
    senderDevice: { type: mongoose.Schema.Types.Mixed, default: null },
    receiver: { type: mongoose.Schema.Types.Mixed, default: null },
    proposedFiles: { type: Array, default: [] },
    files: { type: Array, default: [] },
    downloadsCount: { type: Number, default: 0 },
  },
  { timestamps: false }
);

const quickDropFileSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, index: true },
    fileId: { type: String, required: true },
    name: { type: String, required: true },
    size: { type: Number, required: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    data: { type: Buffer, required: true },
    expiresAtDate: { type: Date, required: true, index: { expires: 900 } },
  },
  { timestamps: false }
);
quickDropFileSchema.index({ sessionId: 1, fileId: 1 }, { unique: true });

const MongoQuickDropSession =
  mongoose.models.QuickDropSession ||
  mongoose.model('QuickDropSession', quickDropSessionSchema);
const MongoQuickDropFile =
  mongoose.models.QuickDropFile ||
  mongoose.model('QuickDropFile', quickDropFileSchema);

// Process-local fallback store for single-instance Node Express
const localSessions = new Map();
const localCodeIndex = new Map();

export function isMongoSharedStore() {
  return mongoose.connection.readyState === 1;
}

export async function createQuickDropSessionRecord(session) {
  if (isMongoSharedStore()) {
    await MongoQuickDropSession.create({
      ...session,
      expiresAtDate: new Date(session.expiresAt),
    });
    return session;
  }
  localSessions.set(session.sessionId, session);
  localCodeIndex.set(session.code, session.sessionId);
  return session;
}

export async function getQuickDropSessionById(sessionId) {
  if (!sessionId) return null;
  if (isMongoSharedStore()) {
    const doc = await MongoQuickDropSession.findOne({ sessionId }).lean();
    return doc || null;
  }
  return localSessions.get(sessionId) || null;
}

export async function getQuickDropSessionByCode(code) {
  if (!code) return null;
  if (isMongoSharedStore()) {
    const doc = await MongoQuickDropSession.findOne({ code })
      .sort({ createdAt: -1 })
      .lean();
    return doc || null;
  }
  const sid = localCodeIndex.get(code);
  return sid ? localSessions.get(sid) || null : null;
}

export async function saveQuickDropSessionRecord(session) {
  if (!session?.sessionId) return session;
  if (isMongoSharedStore()) {
    await MongoQuickDropSession.updateOne(
      { sessionId: session.sessionId },
      {
        $set: {
          status: session.status,
          oneTime: session.oneTime,
          senderDevice: session.senderDevice,
          receiver: session.receiver,
          proposedFiles: session.proposedFiles || [],
          files: session.files || [],
          downloadsCount: session.downloadsCount || 0,
        },
      }
    );
    return session;
  }
  localSessions.set(session.sessionId, session);
  if (session.code && session.status !== 'expired' && session.status !== 'cancelled') {
    localCodeIndex.set(session.code, session.sessionId);
  }
  return session;
}

export async function saveQuickDropUploadedFiles(
  session,
  uploadedFiles,
  sanitizeFileName,
  { append = false } = {}
) {
  const fileRecords = [];
  if (isMongoSharedStore()) {
    if (!append) {
      await MongoQuickDropFile.deleteMany({ sessionId: session.sessionId });
    }
    for (const f of uploadedFiles) {
      const fileId = f.filename
        ? f.filename.split('__')[0]
        : crypto.randomBytes(8).toString('hex');
      const safeName = sanitizeFileName(f.originalname);
      const buffer = f.buffer || fs.readFileSync(f.path);
      if (f.path && fs.existsSync(f.path)) {
        try {
          fs.unlinkSync(f.path);
        } catch {
          // Ignore temp cleanup error
        }
      }
      await MongoQuickDropFile.create({
        sessionId: session.sessionId,
        fileId,
        name: safeName,
        size: f.size,
        mimeType: f.mimetype || 'application/octet-stream',
        data: buffer,
        expiresAtDate: new Date(session.expiresAt),
      });
      fileRecords.push({
        fileId,
        name: safeName,
        size: f.size,
        mimeType: f.mimetype || 'application/octet-stream',
        downloaded: false,
      });
    }
    return fileRecords;
  }

  for (const f of uploadedFiles) {
    const [fileId] = f.filename.split('__');
    const safeName = sanitizeFileName(f.originalname);
    fileRecords.push({
      fileId,
      name: safeName,
      size: f.size,
      mimeType: f.mimetype || 'application/octet-stream',
      storedPath: f.path,
      downloaded: false,
    });
  }
  return fileRecords;
}

export async function readQuickDropFileBuffer(session, fileEntry) {
  if (isMongoSharedStore()) {
    const doc = await MongoQuickDropFile.findOne({
      sessionId: session.sessionId,
      fileId: fileEntry.fileId,
    }).lean();
    if (!doc?.data) return null;
    return Buffer.isBuffer(doc.data) ? doc.data : Buffer.from(doc.data.buffer || doc.data);
  }
  if (!fileEntry?.storedPath || !fs.existsSync(fileEntry.storedPath)) return null;
  return fs.readFileSync(fileEntry.storedPath);
}

export async function deleteQuickDropSessionFiles(session) {
  if (isMongoSharedStore()) {
    await MongoQuickDropFile.deleteMany({ sessionId: session.sessionId }).catch(() => {});
  }
  if (session?.dirPath) {
    try {
      if (fs.existsSync(session.dirPath)) {
        fs.rmSync(session.dirPath, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function cleanLocalExpiredSessions() {
  const now = Date.now();
  for (const [id, session] of localSessions.entries()) {
    if (
      now >= session.expiresAt &&
      session.status !== 'completed' &&
      session.status !== 'transfer_completed' &&
      session.status !== 'receiver_downloaded' &&
      session.status !== 'cancelled'
    ) {
      session.status = 'expired';
      if (session.code) localCodeIndex.delete(session.code);
      if (session.dirPath && fs.existsSync(session.dirPath)) {
        try {
          fs.rmSync(session.dirPath, { recursive: true, force: true });
        } catch {
          // Ignore
        }
      }
    }
    if (now >= session.expiresAt + 15 * 60 * 1000) {
      if (session.code) localCodeIndex.delete(session.code);
      localSessions.delete(id);
    }
  }
}
