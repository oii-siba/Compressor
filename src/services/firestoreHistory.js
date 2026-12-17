import {
  collection,
  getDocs,
  deleteDoc,
  doc,
  orderBy,
  query,
  limit,
  onSnapshot,
  serverTimestamp,
  setDoc,
  getDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, firebaseProjectId, isFirebaseConfigured } from '../config/firebase';
import { deleteCloudFile, uploadProcessedFileToCloud } from './cloudStorage';
import {
  getCachedOperations,
  setCachedOperations,
  getCachedUserProfile,
  setCachedUserProfile,
} from './userCache';

const recentSaves = new Set();
const inFlightOps = new Map();
const inFlightProfile = new Map();

export function generateOperationId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeOperationType(opType) {
  if (opType === 'convert' || opType === 'conversion') return 'conversion';
  return 'compression';
}

export async function ensureUserDocument(user, extra = {}) {
  if (!isFirebaseConfigured || !db || !user?.uid) return null;

  const cached = getCachedUserProfile(user.uid);
  if (cached && !extra.name) {
    // Refresh from Firestore in background so preferences stay synced across devices
    fetchUserProfile(user.uid).catch(() => {});
    return cached;
  }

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

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    Object.entries(val).forEach(([k, v]) => {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    });
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(fv) {
  if (!fv || typeof fv !== 'object') return null;
  if ('nullValue' in fv) return null;
  if ('booleanValue' in fv) return Boolean(fv.booleanValue);
  if ('integerValue' in fv) return Number(fv.integerValue);
  if ('doubleValue' in fv) return Number(fv.doubleValue);
  if ('stringValue' in fv) return fv.stringValue;
  if ('timestampValue' in fv) return fv.timestampValue;
  if ('arrayValue' in fv) {
    return (fv.arrayValue?.values || []).map((v) => fromFirestoreValue(v));
  }
  if ('mapValue' in fv) {
    return fromFirestoreFields(fv.mapValue?.fields || {});
  }
  return null;
}

function fromFirestoreFields(fields = {}) {
  const out = {};
  Object.entries(fields).forEach(([k, v]) => {
    out[k] = fromFirestoreValue(v);
  });
  return out;
}

async function patchUserDocumentRest(uid, updates) {
  if (!firebaseProjectId || !auth?.currentUser) {
    throw new Error('Authentication session unavailable for saving settings.');
  }
  const idToken = await auth.currentUser.getIdToken();
  const keys = Object.keys(updates).filter((k) => updates[k] !== undefined);
  if (keys.length === 0) return;

  const maskParams = keys
    .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseProjectId
  )}/databases/(default)/documents/users/${encodeURIComponent(uid)}?${maskParams}`;

  const fields = {};
  keys.forEach((k) => {
    fields[k] = toFirestoreValue(updates[k]);
  });

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ fields }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg = errData?.error?.message || `Firestore save failed (HTTP ${res.status}).`;
      throw new Error(msg);
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Network timeout while saving settings to Firestore.');
    }
    throw err;
  } finally {
    clearTimeout(timerId);
  }
}

async function getUserDocumentRest(uid) {
  if (!firebaseProjectId || !auth?.currentUser) return null;
  const idToken = await auth.currentUser.getIdToken();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseProjectId
  )}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
      signal: controller.signal,
    });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    const data = await res.json();
    return data?.fields ? fromFirestoreFields(data.fields) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timerId);
  }
}

export async function fetchUserProfile(uid) {
  if (!isFirebaseConfigured || !uid) return null;
  let profile = null;
  if (db) {
    let timerId = null;
    try {
      const userRef = doc(db, 'users', uid);
      const snap = await Promise.race([
        getDoc(userRef),
        new Promise((_, reject) => {
          timerId = setTimeout(() => reject(new Error('timeout')), 8000);
        }),
      ]);
      if (snap?.exists?.()) {
        profile = snap.data();
      }
    } catch {
      profile = await getUserDocumentRest(uid);
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  } else {
    profile = await getUserDocumentRest(uid);
  }
  if (profile) {
    setCachedUserProfile(uid, profile);
  }
  return profile;
}

export async function updateUserPreferences(uid, updates) {
  if (!isFirebaseConfigured || !uid) return;
  const userRef = db ? doc(db, 'users', uid) : null;

  let sdkSaved = false;
  let sdkError = null;

  if (userRef) {
    const timeoutMs = 8000;
    let timerId = null;
    try {
      await Promise.race([
        setDoc(userRef, updates, { merge: true }),
        new Promise((_, reject) => {
          timerId = setTimeout(() => reject(new Error('SDK_TIMEOUT')), timeoutMs);
        }),
      ]);
      sdkSaved = true;
    } catch (err) {
      sdkError = err;
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  if (!sdkSaved) {
    try {
      await patchUserDocumentRest(uid, updates);
    } catch (restErr) {
      throw new Error(
        restErr?.message ||
          (sdkError?.message && sdkError.message !== 'SDK_TIMEOUT'
            ? sdkError.message
            : 'Unable to save settings to Firestore. Please check your connection and try again.')
      );
    }
  }

  const prev = getCachedUserProfile(uid) || {};
  setCachedUserProfile(uid, { ...prev, ...updates });
}

/**
 * Save a completed compression or conversion record to:
 * users/{userId}/operations/{operationId}
 * Uses deterministic operationId with setDoc to prevent duplicate records.
 */
export async function saveProcessingHistory(uid, record) {
  if (!isFirebaseConfigured || !db || !uid) {
    return { ok: false, skipped: true };
  }
  if (record?.status && record.status !== 'completed') {
    return { ok: false, skipped: true };
  }

  const operationId = record.operationId || generateOperationId();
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

  const dedupKey = `${uid}:${operationId}`;
  if (recentSaves.has(dedupKey)) {
    return { ok: true, id: operationId, deduplicated: true };
  }
  recentSaves.add(dedupKey);
  setTimeout(() => recentSaves.delete(dedupKey), 10000);

  const nowIso = new Date().toISOString();
  const payload = {
    userId: uid,
    fileName,
    processedName,
    operationType: normalizeOperationType(record.operationType),
    inputFormat: (record.inputFormat || 'FILE').toUpperCase(),
    outputFormat: (record.outputFormat || 'FILE').toUpperCase(),
    originalSize,
    outputSize,
    savedBytes,
    compressionPercentage,
    storagePath: record.storagePath || null,
    mimeType: record.mimeType || 'application/octet-stream',
    cloudSaved: Boolean(record.storagePath),
    cloudError: record.cloudError || null,
    status: 'completed',
    downloadUrl: record.downloadUrl || null,
    processingDate: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const opDocRef = doc(db, 'users', uid, 'operations', operationId);
    await setDoc(opDocRef, payload);

    const existing = getCachedOperations(uid) || [];
    if (!existing.some((op) => op.id === operationId)) {
      setCachedOperations(uid, [
        { ...payload, id: operationId, createdAtMs: Date.now() },
        ...existing,
      ]);
    }

    return { ok: true, id: operationId };
  } catch (err) {
    recentSaves.delete(dedupKey);
    return { ok: false, error: err?.message || 'Could not save processing history.' };
  }
}

/**
 * Upload processed Blob to Firebase Storage, then save Firestore history record.
 * Cleans up orphaned Storage object if Firestore save fails.
 */
export async function saveOperationWithCloudFile(uid, item, onUploadProgress) {
  if (!isFirebaseConfigured || !db || !uid || !item?.blob) {
    return { ok: false, error: 'Missing authenticated user or processed file.' };
  }

  const operationId = item.operationId || generateOperationId();
  const processedName = item.processedName || item.originalName || 'processed-file';
  const mimeType = item.mimeType || item.blob.type || 'application/octet-stream';

  const inputExt = item.originalName?.includes('.')
    ? item.originalName.split('.').pop().toUpperCase()
    : item.inputFormat || 'FILE';

  const baseRecord = {
    operationId,
    fileName: item.originalName || processedName,
    processedName,
    operationType: item.operationType || 'compression',
    inputFormat: inputExt,
    outputFormat: item.outputFormat || 'FILE',
    originalSize: item.originalSize || 0,
    outputSize: item.finalSize ?? item.outputSize ?? item.blob.size,
    savedBytes:
      item.spaceSaved ??
      Math.max(0, (item.originalSize || 0) - (item.finalSize || item.blob.size)),
    compressionPercentage: item.percentage ?? item.compressionPercentage ?? 0,
    mimeType,
    status: 'completed',
  };

  let uploaded = null;
  try {
    uploaded = await uploadProcessedFileToCloud(
      uid,
      operationId,
      processedName,
      item.blob,
      mimeType,
      onUploadProgress
    );
  } catch (uploadErr) {
    const uploadMsg = uploadErr?.message || 'Cloud file upload failed.';
    // Still record the operation metadata in Firestore so it appears in Dashboard history
    // (marked cloudSaved: false / History Only) instead of disappearing completely.
    const fallbackHistory = await saveProcessingHistory(uid, {
      ...baseRecord,
      storagePath: null,
      downloadUrl: null,
      cloudError: uploadMsg,
    });
    return {
      ok: false,
      partialHistorySaved: Boolean(fallbackHistory?.ok),
      id: fallbackHistory?.ok ? operationId : null,
      stage: 'storage',
      error: uploadMsg,
    };
  }

  const historyRes = await saveProcessingHistory(uid, {
    ...baseRecord,
    storagePath: uploaded.storagePath,
    downloadUrl: uploaded.downloadUrl,
    cloudError: null,
  });

  if (!historyRes.ok) {
    // Clean up orphaned Storage object if Firestore write failed
    await deleteCloudFile(uploaded.storagePath).catch(() => {});
    return {
      ok: false,
      stage: 'firestore',
      error: historyRes.error || 'Could not save operation metadata to Firestore.',
    };
  }

  return {
    ok: true,
    id: operationId,
    storagePath: uploaded.storagePath,
    downloadUrl: uploaded.downloadUrl,
  };
}

export const saveOperationRecord = saveProcessingHistory;

function mapSnapshotDocs(docs) {
  return docs.map((d) => {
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
}

/**
 * Deduplicated Firestore fetch with UID-scoped cache update.
 */
export async function fetchUserOperations(uid, maxRows = 250) {
  if (!isFirebaseConfigured || !db || !uid) return [];

  const cacheKey = `${uid}:${maxRows}`;
  if (inFlightOps.has(cacheKey)) {
    return inFlightOps.get(cacheKey);
  }

  const promise = (async () => {
    const opsRef = collection(db, 'users', uid, 'operations');
    const q = query(opsRef, orderBy('createdAt', 'desc'), limit(maxRows));
    const snap = await getDocs(q);
    const rows = mapSnapshotDocs(snap.docs);
    setCachedOperations(uid, rows);
    return rows;
  })().finally(() => {
    inFlightOps.delete(cacheKey);
  });

  inFlightOps.set(cacheKey, promise);
  return promise;
}

/**
 * Real-time Firestore listener for cross-device Dashboard synchronization.
 */
export function subscribeUserOperations(uid, { onData, onError, maxRows = 250 } = {}) {
  if (!isFirebaseConfigured || !db || !uid) return () => {};

  const opsRef = collection(db, 'users', uid, 'operations');
  const q = query(opsRef, orderBy('createdAt', 'desc'), limit(maxRows));

  return onSnapshot(
    q,
    (snap) => {
      const rows = mapSnapshotDocs(snap.docs);
      setCachedOperations(uid, rows);
      onData?.(rows);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Delete both the Firebase Storage object (if present) and the Firestore history record.
 */
export async function deleteUserOperation(uid, operationId, storagePath = null) {
  if (!isFirebaseConfigured || !db || !uid || !operationId) return;

  if (storagePath) {
    await deleteCloudFile(storagePath);
  }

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

  // Clean up associated Storage objects first (best effort per item)
  await Promise.allSettled(
    snap.docs
      .map((d) => d.data()?.storagePath)
      .filter(Boolean)
      .map((path) => deleteCloudFile(path))
  );

  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  setCachedOperations(uid, []);
  return snap.size;
}
