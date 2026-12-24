import { initializeApp, getApps, deleteApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
} from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const configuredAuthDomain =
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'compressor-f9d68.firebaseapp.com';
const resolvedAuthDomain =
  typeof window !== 'undefined' &&
  window.location.hostname === 'compressor-app-theta.vercel.app'
    ? 'compressor-app-theta.vercel.app'
    : configuredAuthDomain;

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: resolvedAuthDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.apiKey !== 'your-firebase-api-key'
);

let app = null;
let auth = null;
let db = null;
let storage = null;
let googleProvider = null;

const slotRegistry = new Map();
let activeSlotId = 'default';

function createFirebaseSlot(slotId) {
  const existingApp =
    slotId === 'default'
      ? getApps().find((a) => a.name === '[DEFAULT]')
      : getApps().find((a) => a.name === slotId);

  const slotApp =
    existingApp ||
    (slotId === 'default'
      ? initializeApp(firebaseConfig)
      : initializeApp(firebaseConfig, slotId));

  let slotAuth = null;
  try {
    slotAuth = initializeAuth(slotApp, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    slotAuth = getAuth(slotApp);
  }

  let slotDb = null;
  try {
    slotDb = initializeFirestore(slotApp, {
      experimentalForceLongPolling: true,
    });
  } catch {
    slotDb = getFirestore(slotApp);
  }

  const slotStorage = getStorage(slotApp);
  const entry = { app: slotApp, auth: slotAuth, db: slotDb, storage: slotStorage };
  slotRegistry.set(slotId, entry);
  return entry;
}

export function getFirebaseSlot(slotId = 'default') {
  if (!isFirebaseConfigured) return null;
  const key = slotId || 'default';
  if (slotRegistry.has(key)) {
    return slotRegistry.get(key);
  }
  return createFirebaseSlot(key);
}

export function setActiveFirebaseSlot(slotId = 'default') {
  if (!isFirebaseConfigured) return null;
  const key = slotId || 'default';
  const entry = getFirebaseSlot(key);
  activeSlotId = key;
  app = entry.app;
  auth = entry.auth;
  db = entry.db;
  storage = entry.storage;
  return entry;
}

export function getActiveFirebaseSlotId() {
  return activeSlotId;
}

export async function deleteFirebaseSlot(slotId) {
  if (!slotId || slotId === 'default' || slotId === activeSlotId) return false;
  const entry = slotRegistry.get(slotId);
  slotRegistry.delete(slotId);
  if (entry?.app) {
    try {
      await deleteApp(entry.app);
    } catch {
      // Ignore cleanup errors for already-deleted apps
    }
  }
  return true;
}

if (isFirebaseConfigured) {
  setActiveFirebaseSlot('default');
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
}

export const firebaseProjectId = firebaseConfig.projectId || '';
export { app, auth, db, storage, googleProvider };
