import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_DATA_DIR = path.join(__dirname, '..', 'data');
const TMP_DATA_DIR = path.join(os.tmpdir(), 'compressor-data');
const DATA_DIR = process.env.VERCEL ? TMP_DATA_DIR : LOCAL_DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'db.json');

let usingMongo = false;
let mongoError = null;

const userSchema = new mongoose.Schema(
  {
    uid: { type: String, index: true, sparse: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: '' },
    plan: { type: String, enum: ['FREE', 'PRO'], default: 'FREE' },
    subscription_type: { type: String, enum: ['free', 'lifetime'], default: 'free' },
    lifetime_access: { type: Boolean, default: false },
    membership_status: { type: String, default: 'active' },
    daily_usage_count: { type: Number, default: 0 },
    daily_usage_date: { type: String, default: '' },
    quota_cycle_used: { type: Number, default: 0 },
    quota_cycle_started_at: { type: String, default: '' },
    quota_reset_at: { type: String, default: '' },
    quota_restored_notice: { type: Boolean, default: false },
    email_verified: { type: Boolean, default: false },
    email_verified_at: { type: String, default: '' },
    total_files_processed: { type: Number, default: 0 },
    total_bytes_processed: { type: Number, default: 0 },
    compression_ops: { type: Number, default: 0 },
    conversion_ops: { type: Number, default: 0 },
    video_ops: { type: Number, default: 0 },
    batch_ops: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const paymentSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    transaction_id: { type: String, required: true, unique: true },
    product_id: { type: String, default: 'pdt_0NtrvXQMWgS8xfiki0NQS' },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'USD' },
    payment_status: { type: String, required: true },
    payment_provider: { type: String, required: true },
    purchased_at: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const historySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    operation: { type: String, enum: ['compress', 'convert'], required: true },
    originalName: { type: String, required: true },
    processedName: { type: String, required: true },
    storedFilename: { type: String, required: true },
    originalSize: { type: Number, required: true },
    finalSize: { type: Number, required: true },
    outputFormat: { type: String, required: true },
    compressionPercentage: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const quotaEventSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    operation_id: { type: String, required: true },
    operation_type: { type: String, enum: ['compression', 'conversion', 'video'], default: 'compression' },
    status: { type: String, enum: ['completed'], default: 'completed' },
    slots: { type: Number, required: true, min: 1 },
    bytes: { type: Number, default: 0 },
    created_at: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);
quotaEventSchema.index({ user_id: 1, operation_id: 1 }, { unique: true });

const verificationTokenSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    token_hash: { type: String, required: true, unique: true },
    expires_at: { type: Date, required: true, index: true },
    used_at: { type: Date, default: null },
    created_at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

const MongoUser = mongoose.models.User || mongoose.model('User', userSchema);
const MongoPayment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
const MongoHistory = mongoose.models.History || mongoose.model('History', historySchema);
const MongoQuotaEvent = mongoose.models.QuotaEvent || mongoose.model('QuotaEvent', quotaEventSchema);
const MongoVerificationToken =
  mongoose.models.VerificationToken || mongoose.model('VerificationToken', verificationTokenSchema);

const ROLLING_WINDOW_MS = 24 * 60 * 60 * 1000;
const userQuotaLocks = new Map();

function withUserQuotaLock(userId, task) {
  const prev = userQuotaLocks.get(userId) || Promise.resolve();
  const next = prev.then(task, task);
  userQuotaLocks.set(
    userId,
    next.finally(() => {
      if (userQuotaLocks.get(userId) === next) {
        userQuotaLocks.delete(userId);
      }
    })
  );
  return next;
}

function ensureLocalDb() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(
        DB_FILE,
        JSON.stringify({ users: [], payments: [], history: [], quotaEvents: [], verificationTokens: [] }, null, 2)
      );
    }
  } catch {
    // Ignore read-only filesystem errors when running in serverless environments
  }
}

function readLocalDb() {
  ensureLocalDb();
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
    if (!Array.isArray(parsed.payments)) parsed.payments = [];
    if (!Array.isArray(parsed.users)) parsed.users = [];
    if (!Array.isArray(parsed.history)) parsed.history = [];
    if (!Array.isArray(parsed.quotaEvents)) parsed.quotaEvents = [];
    if (!Array.isArray(parsed.verificationTokens)) parsed.verificationTokens = [];
    return parsed;
  } catch {
    return { users: [], payments: [], history: [], quotaEvents: [], verificationTokens: [] };
  }
}

function writeLocalDb(data) {
  ensureLocalDb();
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
  } catch {
    // Ignore read-only filesystem write errors
  }
}

function sanitizeMongoError(err) {
  const raw = String(err?.message || 'MongoDB connection failed');
  // Never expose connection strings or credentials in error messages
  return raw.replace(/mongodb(\+srv)?:\/\/[^\s@]+@/gi, 'mongodb$1://***@').slice(0, 220);
}

function attachMongoListeners() {
  if (globalThis.__compressorMongoListenersAttached) return;
  globalThis.__compressorMongoListenersAttached = true;

  mongoose.connection.on('connected', () => {
    usingMongo = true;
    mongoError = null;
  });

  mongoose.connection.on('disconnected', () => {
    usingMongo = false;
    globalThis.__compressorMongoPromise = null;
  });

  mongoose.connection.on('error', (err) => {
    usingMongo = false;
    mongoError = sanitizeMongoError(err);
    if (mongoose.connection.readyState !== 1) {
      globalThis.__compressorMongoPromise = null;
    }
  });
}

export async function ensureMongoConnected() {
  const rawUri = process.env.MONGODB_URI;
  const uri = rawUri ? rawUri.trim().replace(/^["']|["']$/g, '') : '';
  if (!uri) {
    usingMongo = false;
    mongoError = 'MONGODB_URI not configured';
    return false;
  }

  attachMongoListeners();

  if (mongoose.connection.readyState === 1) {
    usingMongo = true;
    mongoError = null;
    return true;
  }

  // Clear stale resolved/rejected promise if socket is disconnected
  if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
    globalThis.__compressorMongoPromise = null;
  }

  if (!globalThis.__compressorMongoPromise) {
    const connectWithRetry = async () => {
      const opts = {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        maxPoolSize: 10,
        minPoolSize: 0,
        heartbeatFrequencyMS: 10000,
      };
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          if (mongoose.connection.readyState === 1) {
            usingMongo = true;
            mongoError = null;
            return true;
          }
          await mongoose.connect(uri, opts);
          usingMongo = true;
          mongoError = null;
          console.log('Connected to MongoDB');
          return true;
        } catch (err) {
          usingMongo = false;
          mongoError = sanitizeMongoError(err);
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 500));
          } else {
            globalThis.__compressorMongoPromise = null;
            console.warn('MongoDB unavailable:', mongoError);
            return false;
          }
        }
      }
      return false;
    };

    globalThis.__compressorMongoPromise = connectWithRetry();
  }
  return globalThis.__compressorMongoPromise;
}

export async function initDatabase() {
  const connected = await ensureMongoConnected();
  if (!connected) {
    ensureLocalDb();
  }
}

export function getDbStatus() {
  return {
    connected: usingMongo,
    mode: usingMongo ? 'mongodb' : 'local-json',
    detail: mongoError,
  };
}

export async function findUserByEmail(email) {
  const normalized = email.toLowerCase().trim();
  if (usingMongo) {
    const doc = await MongoUser.findOne({ email: normalized }).lean();
    return doc ? { ...doc, id: String(doc._id) } : null;
  }
  const db = readLocalDb();
  return db.users.find((u) => u.email === normalized) || null;
}

export async function findUserById(id) {
  if (usingMongo) {
    const doc = await MongoUser.findOne({ $or: [{ uid: id }, { _id: mongoose.isValidObjectId(id) ? id : undefined }] }).lean();
    return doc ? { ...doc, id: String(doc._id) } : null;
  }
  const db = readLocalDb();
  return db.users.find((u) => u.uid === id || u.id === id) || null;
}

export async function createUser({ uid = null, name, email, passwordHash = '' }) {
  const normalized = email.toLowerCase().trim();
  if (usingMongo) {
    const doc = await MongoUser.create({
      uid,
      name: name.trim(),
      email: normalized,
      passwordHash,
      plan: 'FREE',
      subscription_type: 'free',
      lifetime_access: false,
      membership_status: 'active',
    });
    return { ...doc.toObject(), id: String(doc._id) };
  }
  const db = readLocalDb();
  const user = {
    id: uid || `usr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    uid: uid || null,
    name: name.trim(),
    email: normalized,
    passwordHash,
    plan: 'FREE',
    subscription_type: 'free',
    lifetime_access: false,
    membership_status: 'active',
    daily_usage_count: 0,
    daily_usage_date: '',
    quota_cycle_used: 0,
    quota_cycle_started_at: '',
    quota_reset_at: '',
    quota_restored_notice: false,
    email_verified: false,
    email_verified_at: '',
    total_files_processed: 0,
    total_bytes_processed: 0,
    compression_ops: 0,
    conversion_ops: 0,
    video_ops: 0,
    batch_ops: 0,
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  writeLocalDb(db);
  return user;
}

export async function ensureEntitlementUser({ uid, email, name }) {
  let user = await findUserById(uid);
  if (!user && email) {
    user = await findUserByEmail(email);
  }
  if (!user) {
    user = await createUser({
      uid,
      name: name || email?.split('@')[0] || 'User',
      email: email || `${uid}@users.compressor.local`,
    });
  } else if (uid && !user.uid) {
    user = await updateUser(user.id, { uid });
  }
  return user;
}

export async function updateUser(id, updates) {
  if (usingMongo) {
    const query = mongoose.isValidObjectId(id) ? { _id: id } : { uid: id };
    const doc = await MongoUser.findOneAndUpdate(query, updates, { new: true }).lean();
    return doc ? { ...doc, id: String(doc._id) } : null;
  }
  const db = readLocalDb();
  const idx = db.users.findIndex((u) => u.id === id || u.uid === id);
  if (idx === -1) return null;
  db.users[idx] = { ...db.users[idx], ...updates };
  writeLocalDb(db);
  return db.users[idx];
}

export async function findPaymentByTransactionId(transactionId) {
  if (usingMongo) {
    return MongoPayment.findOne({ transaction_id: transactionId }).lean();
  }
  const db = readLocalDb();
  return db.payments.find((p) => p.transaction_id === transactionId) || null;
}

export async function getUserPayments(userId) {
  if (usingMongo) {
    return MongoPayment.find({ user_id: userId }).sort({ purchased_at: -1 }).lean();
  }
  const db = readLocalDb();
  return db.payments
    .filter((p) => p.user_id === userId)
    .sort((a, b) => new Date(b.purchased_at) - new Date(a.purchased_at));
}

export async function activateLifetimePro({
  userId,
  email,
  transactionId,
  productId = 'pdt_0NtrvXQMWgS8xfiki0NQS',
  amount = 6.99,
  currency = 'USD',
  paymentStatus = 'succeeded',
  paymentProvider = 'dodo_payments',
}) {
  // Idempotency: prevent duplicate payment processing
  const existingTx = await findPaymentByTransactionId(transactionId);
  if (existingTx) {
    return { alreadyProcessed: true, payment: existingTx };
  }

  const user = await ensureEntitlementUser({ uid: userId, email });
  const targetUserId = user.uid || user.id;

  const paymentRecord = {
    user_id: targetUserId,
    transaction_id: transactionId,
    product_id: productId,
    amount: Number(amount),
    currency: String(currency || 'USD').toUpperCase(),
    payment_status: paymentStatus,
    payment_provider: paymentProvider,
    purchased_at: new Date().toISOString(),
  };

  if (usingMongo) {
    await MongoPayment.create(paymentRecord);
  } else {
    const db = readLocalDb();
    db.payments.unshift(paymentRecord);
    writeLocalDb(db);
  }

  const updatedUser = await updateUser(user.id, {
    plan: 'PRO',
    subscription_type: 'lifetime',
    lifetime_access: true,
    membership_status: 'active',
  });

  return { alreadyProcessed: false, payment: paymentRecord, user: updatedUser };
}

const RESET_CYCLE_MS = 24 * 60 * 60 * 1000;

async function syncUserQuotaCycle(user, { nowMs = Date.now(), dailyQuota = 20 } = {}) {
  let used = Number(user.quota_cycle_used) || 0;
  let resetAt = user.quota_reset_at || '';
  let cycleStartedAt = user.quota_cycle_started_at || '';
  let restoredNotice = Boolean(user.quota_restored_notice);

  // If the 24-hour reset time has passed after reaching the full limit, atomically start a fresh cycle
  if (resetAt && nowMs >= new Date(resetAt).getTime()) {
    used = 0;
    resetAt = '';
    cycleStartedAt = new Date(nowMs).toISOString();
    restoredNotice = true;
    user = await updateUser(user.id, {
      quota_cycle_used: 0,
      quota_reset_at: '',
      quota_cycle_started_at: cycleStartedAt,
      quota_restored_notice: true,
    });
  }

  const remaining = Math.max(0, dailyQuota - used);
  const limitReached = remaining === 0;

  return {
    user,
    status: {
      usedInWindow: used,
      remaining,
      dailyQuota,
      limitReached,
      quotaRestored: restoredNotice && used === 0,
      cycleStartedAt: cycleStartedAt || null,
      resetAt: resetAt || null,
      serverTime: new Date(nowMs).toISOString(),
    },
  };
}

export async function getRollingQuotaStatus(
  userId,
  { nowMs = Date.now(), dailyQuota = 20 } = {}
) {
  return withUserQuotaLock(userId, async () => {
    const user = await findUserById(userId);
    if (!user) {
      return {
        usedInWindow: 0,
        remaining: dailyQuota,
        dailyQuota,
        limitReached: false,
        quotaRestored: false,
        cycleStartedAt: null,
        resetAt: null,
        serverTime: new Date(nowMs).toISOString(),
      };
    }
    const { status } = await syncUserQuotaCycle(user, { nowMs, dailyQuota });
    return status;
  });
}

export async function consumeRollingQuota({
  userId,
  operationId,
  operationType = 'compression',
  slots = 1,
  bytes = 0,
  isBatch = false,
  dailyQuota = 20,
  bypassQuota = false,
  nowMs = Date.now(),
}) {
  return withUserQuotaLock(userId, async () => {
    const safeSlots = Math.max(1, Number(slots) || 1);
    const safeBytes = Math.max(0, Number(bytes) || 0);
    const safeOpId =
      operationId || `op_${nowMs}_${Math.random().toString(36).slice(2, 10)}`;

    // Idempotency: prevent duplicate requests from consuming quota twice (scoped to user_id)
    let existingEvent = null;
    if (usingMongo) {
      existingEvent = await MongoQuotaEvent.findOne({ user_id: userId, operation_id: safeOpId }).lean();
    } else {
      const db = readLocalDb();
      existingEvent =
        db.quotaEvents.find((e) => e.user_id === userId && e.operation_id === safeOpId) || null;
    }

    let user = await findUserById(userId);
    if (!user) {
      return { allowed: false, alreadyRecorded: false, quotaStatus: null };
    }

    const synced = await syncUserQuotaCycle(user, { nowMs, dailyQuota });
    user = synced.user;

    if (existingEvent) {
      return { allowed: true, alreadyRecorded: true, user, quotaStatus: synced.status };
    }

    if (!bypassQuota && synced.status.usedInWindow + safeSlots > dailyQuota) {
      return { allowed: false, alreadyRecorded: false, quotaStatus: synced.status };
    }

    const createdAtIso = new Date(nowMs).toISOString();
    if (usingMongo) {
      await MongoQuotaEvent.create({
        user_id: userId,
        operation_id: safeOpId,
        operation_type: operationType,
        status: 'completed',
        slots: safeSlots,
        bytes: safeBytes,
        created_at: new Date(nowMs),
      });
    } else {
      const db = readLocalDb();
      db.quotaEvents.push({
        user_id: userId,
        operation_id: safeOpId,
        operation_type: operationType,
        status: 'completed',
        slots: safeSlots,
        bytes: safeBytes,
        created_at: createdAtIso,
      });
      writeLocalDb(db);
    }

    const nextCycleUsed = bypassQuota
      ? synced.status.usedInWindow
      : synced.status.usedInWindow + safeSlots;
    const reachedFullLimit = !bypassQuota && nextCycleUsed >= dailyQuota;
    const nextResetAt = bypassQuota
      ? user.quota_reset_at || ''
      : reachedFullLimit
        ? new Date(nowMs + RESET_CYCLE_MS).toISOString()
        : '';

    const updatedUser = await updateUser(user.id, {
      quota_cycle_used: nextCycleUsed,
      quota_cycle_started_at: user.quota_cycle_started_at || createdAtIso,
      quota_reset_at: nextResetAt,
      quota_restored_notice: false,
      total_files_processed: (user.total_files_processed || 0) + safeSlots,
      total_bytes_processed: (user.total_bytes_processed || 0) + safeBytes,
      compression_ops:
        (user.compression_ops || 0) + (operationType === 'compression' ? 1 : 0),
      conversion_ops:
        (user.conversion_ops || 0) + (operationType === 'conversion' ? 1 : 0),
      video_ops: (user.video_ops || 0) + (operationType === 'video' ? 1 : 0),
      batch_ops: (user.batch_ops || 0) + (isBatch || safeSlots > 1 ? 1 : 0),
    });

    const finalRemaining = bypassQuota ? null : Math.max(0, dailyQuota - nextCycleUsed);
    const quotaStatus = {
      usedInWindow: nextCycleUsed,
      remaining: finalRemaining ?? 0,
      dailyQuota,
      limitReached: !bypassQuota && finalRemaining === 0,
      quotaRestored: false,
      cycleStartedAt: updatedUser.quota_cycle_started_at || createdAtIso,
      resetAt: nextResetAt || null,
      serverTime: createdAtIso,
    };

    return { allowed: true, alreadyRecorded: false, user: updatedUser, quotaStatus };
  });
}

export async function incrementDailyUsage(
  userId,
  count = 1,
  { bytes = 0, operationType = 'compression', isBatch = false } = {}
) {
  const today = new Date().toISOString().slice(0, 10);
  const user = await findUserById(userId);
  if (!user) return null;

  const currentCount = user.daily_usage_date === today ? user.daily_usage_count || 0 : 0;
  const safeCount = Math.max(1, Number(count) || 1);
  const safeBytes = Math.max(0, Number(bytes) || 0);

  return updateUser(user.id, {
    daily_usage_date: today,
    daily_usage_count: currentCount + safeCount,
    total_files_processed: (user.total_files_processed || 0) + safeCount,
    total_bytes_processed: (user.total_bytes_processed || 0) + safeBytes,
    compression_ops: (user.compression_ops || 0) + (operationType === 'compression' ? 1 : 0),
    conversion_ops: (user.conversion_ops || 0) + (operationType === 'conversion' ? 1 : 0),
    video_ops: (user.video_ops || 0) + (operationType === 'video' ? 1 : 0),
    batch_ops: (user.batch_ops || 0) + (isBatch || safeCount > 1 ? 1 : 0),
  });
}

export async function addHistoryEntry(entry) {
  if (usingMongo) {
    const doc = await MongoHistory.create(entry);
    return { ...doc.toObject(), id: String(doc._id) };
  }
  const db = readLocalDb();
  const item = {
    ...entry,
    id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  db.history.unshift(item);
  writeLocalDb(db);
  return item;
}

export async function getUserHistory(userId) {
  if (usingMongo) {
    const docs = await MongoHistory.find({ userId }).sort({ createdAt: -1 }).limit(100).lean();
    return docs.map((d) => ({ ...d, id: String(d._id) }));
  }
  const db = readLocalDb();
  return db.history.filter((h) => h.userId === userId);
}

export async function deleteHistoryEntry(userId, entryId) {
  if (usingMongo) {
    const doc = await MongoHistory.findOneAndDelete({ _id: entryId, userId }).lean();
    return doc ? { ...doc, id: String(doc._id) } : null;
  }
  const db = readLocalDb();
  const idx = db.history.findIndex((h) => h.id === entryId && h.userId === userId);
  if (idx === -1) return null;
  const [removed] = db.history.splice(idx, 1);
  writeLocalDb(db);
  return removed;
}

export async function clearUserHistory(userId) {
  if (usingMongo) {
    const res = await MongoHistory.deleteMany({ userId });
    return res.deletedCount || 0;
  }
  const db = readLocalDb();
  const before = db.history.length;
  db.history = db.history.filter((h) => h.userId !== userId);
  writeLocalDb(db);
  return before - db.history.length;
}

export async function markUserEmailVerified(userId) {
  return updateUser(userId, {
    email_verified: true,
    email_verified_at: new Date().toISOString(),
  });
}

export async function createVerificationToken({
  userId,
  email,
  tokenHash,
  ttlMs = 24 * 60 * 60 * 1000,
}) {
  const now = Date.now();
  const expiresAt = new Date(now + ttlMs).toISOString();
  const createdAt = new Date(now).toISOString();

  if (usingMongo) {
    await MongoVerificationToken.deleteMany({ user_id: userId, used_at: null });
    await MongoVerificationToken.create({
      user_id: userId,
      email: String(email || '').toLowerCase().trim(),
      token_hash: tokenHash,
      expires_at: new Date(now + ttlMs),
      used_at: null,
      created_at: new Date(now),
    });
    return { expiresAt };
  }

  const db = readLocalDb();
  db.verificationTokens = db.verificationTokens.filter(
    (t) => !(t.user_id === userId && !t.used_at)
  );
  db.verificationTokens.push({
    user_id: userId,
    email: String(email || '').toLowerCase().trim(),
    token_hash: tokenHash,
    expires_at: expiresAt,
    used_at: null,
    created_at: createdAt,
  });
  writeLocalDb(db);
  return { expiresAt };
}

export async function consumeVerificationToken(tokenHash) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (usingMongo) {
    const tokenDoc = await MongoVerificationToken.findOne({ token_hash: tokenHash });
    if (!tokenDoc) {
      return { ok: false, error: 'Verification link is invalid.' };
    }
    if (tokenDoc.used_at) {
      return { ok: false, error: 'This verification link has already been used.' };
    }
    if (new Date(tokenDoc.expires_at).getTime() < nowMs) {
      return { ok: false, error: 'This verification link has expired. Please request a new one.' };
    }
    tokenDoc.used_at = new Date(nowMs);
    await tokenDoc.save();
    const user = await markUserEmailVerified(tokenDoc.user_id);
    if (!user) return { ok: false, error: 'Account not found for this verification link.' };
    return { ok: true, user };
  }

  const db = readLocalDb();
  const idx = db.verificationTokens.findIndex((t) => t.token_hash === tokenHash);
  if (idx === -1) {
    return { ok: false, error: 'Verification link is invalid.' };
  }
  const tokenRec = db.verificationTokens[idx];
  if (tokenRec.used_at) {
    return { ok: false, error: 'This verification link has already been used.' };
  }
  if (new Date(tokenRec.expires_at).getTime() < nowMs) {
    return { ok: false, error: 'This verification link has expired. Please request a new one.' };
  }
  db.verificationTokens[idx].used_at = nowIso;
  writeLocalDb(db);

  const user = await markUserEmailVerified(tokenRec.user_id);
  if (!user) return { ok: false, error: 'Account not found for this verification link.' };
  return { ok: true, user };
}
