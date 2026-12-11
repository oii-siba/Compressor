import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  orderBy,
  query,
  limit,
  serverTimestamp,
  setDoc,
  getDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
import {
  getCachedOperations,
  setCachedOperations,
  getCachedUserProfile,
  setCachedUserProfile,
} from './userCache';

const recentSaves = new Set();
const inFlightOps = new Map();
const inFlightProfile = new Map();

export async function ensureUserDocument(user, extra = {}) {
  if (!isFirebaseConfigured || !db || !user?.uid) return null;

  const cached = getCachedUserProfile(user.uid);
  if (cached && !extra.name) return cached;

  if (inFlightProfile.has(user.uid)) {
    return inFlightProfile.get(user.uid);
  }

  const promise = (async () => {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    let profile;
    if (!snap.exists()) {
      profile = {
        uid: user.uid,
        name: extra.name || user.displayName || 'User',
        email: user.email || '',
        createdAt: new Date().toISOString(),
        preferences: extra.preferences || {
          theme: 'light',
          defaultOutputFormat: 'original',
          quality: 75,
        },
      };
      await setDoc(userRef, profile);
    } else {
      profile = snap.data();
    }

    setCachedUserProfile(user.uid, profile);
    return profile;
  })().finally(() => {
    inFlightProfile.delete(user.uid);
  });

  inFlightProfile.set(user.uid, promise);
  return promise;
}

export async function updateUserPreferences(uid, updates) {
  if (!isFirebaseConfigured || !db || !uid) return;
  const userRef = doc(db, 'users', uid);
  await setDoc(userRef, updates, { merge: true });
  const prev = getCachedUserProfile(uid) || {};
  setCachedUserProfile(uid, { ...prev, ...updates });
}

/**
 * Save a completed compression or conversion record to:
 * users/{userId}/operations/{operationId}
 * Updates local UID-scoped cache immediately and never throws.
 */
export async function saveProcessingHistory(uid, record) {
  if (!isFirebaseConfigured || !db || !uid) {
    return { ok: false, skipped: true };
  }
  if (record?.status && record.status !== 'completed') {
    return { ok: false, skipped: true };
  }

  const fileName = record.fileName || record.originalName || 'file';
  const processedName = record.processedName || fileName;
  const originalSize = Number(record.originalSize) || 0;
  const outputSize = Number(record.outputSize ?? record.finalSize) || 0;
  const savedBytes =
    record.savedBytes != null
      ? Math.max(0, Number(record.savedBytes))
      : Math.max(0, originalSize - outputSize);
  const compressionPercentage =
    record.compressionPercentage != null
      ? Number(record.compressionPercentage)
      : originalSize > 0
      ? Math.max(0, Math.round((savedBytes / originalSize) * 100))
      : 0;

  const dedupKey = `${uid}:${record.operationType}:${fileName}:${processedName}:${outputSize}`;
  if (recentSaves.has(dedupKey)) {
    return { ok: true, deduplicated: true };
  }
  recentSaves.add(dedupKey);
  setTimeout(() => recentSaves.delete(dedupKey), 5000);

  const nowIso = new Date().toISOString();
  const payload = {
    userId: uid,
    fileName,
    processedName,
    operationType: record.operationType,
    inputFormat: (record.inputFormat || 'FILE').toUpperCase(),
    outputFormat: (record.outputFormat || 'FILE').toUpperCase(),
    originalSize,
    outputSize,
    savedBytes,
    compressionPercentage,
    status: 'completed',
    downloadUrl: record.downloadUrl || null,
    processingDate: nowIso,
    createdAt: serverTimestamp(),
  };

  try {
    const opsRef = collection(db, 'users', uid, 'operations');
    const docRef = await addDoc(opsRef, payload);

    // Update UID-scoped cache so Dashboard/History reflect it immediately
    const existing = getCachedOperations(uid) || [];
    setCachedOperations(uid, [
      { ...payload, id: docRef.id, createdAtMs: Date.now() },
      ...existing,
    ]);

    return { ok: true, id: docRef.id };
  } catch (err) {
    recentSaves.delete(dedupKey);
    return { ok: false, error: err?.message || 'Could not save processing history.' };
  }
}

export const saveOperationRecord = saveProcessingHistory;

/**
 * Deduplicated Firestore fetch with UID-scoped cache update.
 */
export async function fetchUserOperations(uid, maxRows = 100) {
  if (!isFirebaseConfigured || !db || !uid) return [];

  const cacheKey = `${uid}:${maxRows}`;
  if (inFlightOps.has(cacheKey)) {
    return inFlightOps.get(cacheKey);
  }

  const promise = (async () => {
    const opsRef = collection(db, 'users', uid, 'operations');
    const q = query(opsRef, orderBy('createdAt', 'desc'), limit(maxRows));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data();
      const createdAtMs = data.createdAt?.toMillis
        ? data.createdAt.toMillis()
        : data.processingDate
        ? new Date(data.processingDate).getTime()
        : Date.now();
      return {
        id: d.id,
        ...data,
        createdAtMs,
      };
    });

    setCachedOperations(uid, rows);
    return rows;
  })().finally(() => {
    inFlightOps.delete(cacheKey);
  });

  inFlightOps.set(cacheKey, promise);
  return promise;
}

export async function deleteUserOperation(uid, operationId) {
  if (!isFirebaseConfigured || !db || !uid || !operationId) return;
  await deleteDoc(doc(db, 'users', uid, 'operations', operationId));
  const cached = getCachedOperations(uid);
  if (cached) {
    setCachedOperations(
      uid,
      cached.filter((op) => op.id !== operationId)
    );
  }
}

export async function clearAllUserOperations(uid) {
  if (!isFirebaseConfigured || !db || !uid) return 0;
  const opsRef = collection(db, 'users', uid, 'operations');
  const snap = await getDocs(opsRef);
  if (snap.empty) return 0;

  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  setCachedOperations(uid, []);
  return snap.size;
}
