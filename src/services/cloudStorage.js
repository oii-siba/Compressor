import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { isFirebaseConfigured, storage } from '../config/firebase';

function sanitizeFileName(name) {
  return String(name || 'processed-file')
    .replace(/[\\/#?%*:|"<>]/g, '_')
    .trim()
    .slice(0, 180) || 'processed-file';
}

function mapStorageError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'storage/unauthorized':
      return 'Firebase Storage permission denied. Check your Storage security rules or sign in again.';
    case 'storage/canceled':
      return 'Cloud upload was cancelled.';
    case 'storage/quota-exceeded':
      return 'Firebase Storage quota exceeded for this project.';
    case 'storage/unauthenticated':
      return 'Please sign in to save files to your cloud storage.';
    case 'storage/retry-limit-exceeded':
      return 'Network timeout while uploading to cloud storage. Please retry.';
    default:
      return err?.message || 'Unable to access Firebase Storage. Ensure Firebase Storage is enabled in Firebase Console.';
  }
}

/**
 * Upload a processed Blob/File to:
 * users/{userId}/processed/{operationId}/{fileName}
 */
export async function uploadProcessedFileToCloud(
  uid,
  operationId,
  fileName,
  blob,
  mimeType,
  onProgress
) {
  if (!isFirebaseConfigured || !storage || !uid || !blob) {
    throw new Error('Firebase Storage is not configured or user is not signed in.');
  }

  const safeName = sanitizeFileName(fileName);
  const storagePath = `users/${uid}/processed/${operationId}/${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, blob, {
      contentType: mimeType || blob.type || 'application/octet-stream',
      customMetadata: {
        uid,
        operationId,
        originalFileName: safeName,
      },
    });

    const INACTIVITY_TIMEOUT_MS = 20000;
    let settled = false;
    let lastTransferred = -1;
    let timeoutId = null;

    const clearTimer = () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const resetTimer = () => {
      clearTimer();
      timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          task.cancel();
        } catch {
          // Ignore cancel error
        }
        reject(
          new Error(
            'Firebase Storage upload timed out. Ensure Firebase Storage is enabled in Firebase Console and storage.rules are published.'
          )
        );
      }, INACTIVITY_TIMEOUT_MS);
    };

    resetTimer();

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.bytesTransferred !== lastTransferred) {
          lastTransferred = snapshot.bytesTransferred;
          resetTimer();
        }
        if (snapshot.totalBytes > 0 && onProgress) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(pct);
        }
      },
      (err) => {
        clearTimer();
        if (settled) return;
        settled = true;
        reject(new Error(mapStorageError(err)));
      },
      async () => {
        clearTimer();
        if (settled) return;
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          settled = true;
          resolve({ storagePath, downloadUrl });
        } catch (err) {
          settled = true;
          reject(new Error(mapStorageError(err)));
        }
      }
    );
  });
}

/**
 * Fetch a fresh authenticated download URL for a stored file from any device.
 */
export async function getCloudFileDownloadUrl(storagePath) {
  if (!isFirebaseConfigured || !storage || !storagePath) {
    throw new Error('Cloud file path is unavailable.');
  }
  try {
    const storageRef = ref(storage, storagePath);
    return await getDownloadURL(storageRef);
  } catch (err) {
    throw new Error(mapStorageError(err));
  }
}

/**
 * Download a saved cloud file on any device using its Storage path (or fallback URL).
 */
export async function downloadCloudFile(item) {
  let url = item?.downloadUrl || null;
  if (item?.storagePath && storage) {
    url = await getCloudFileDownloadUrl(item.storagePath);
  }
  if (!url) {
    throw new Error('No cloud download link is available for this file.');
  }

  const fileName = item.processedName || item.fileName || 'compressor-file';

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  } catch {
    // Fallback to direct link if CORS prevents fetch
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

/**
 * Delete a file from Firebase Storage safely.
 */
export async function deleteCloudFile(storagePath) {
  if (!isFirebaseConfigured || !storage || !storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    if (err?.code === 'storage/object-not-found') return;
    throw new Error(mapStorageError(err));
  }
}
