// UID-scoped in-memory + sessionStorage cache (cleared on logout)
const opsMemoryCache = new Map();
const profileMemoryCache = new Map();

const OPS_PREFIX = 'compressor_ops_';
const PROFILE_PREFIX = 'compressor_profile_';

export function getCachedOperations(uid) {
  if (!uid) return null;
  if (opsMemoryCache.has(uid)) return opsMemoryCache.get(uid);
  try {
    const raw = sessionStorage.getItem(`${OPS_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    opsMemoryCache.set(uid, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function setCachedOperations(uid, operations) {
  if (!uid) return;
  opsMemoryCache.set(uid, operations);
  try {
    sessionStorage.setItem(`${OPS_PREFIX}${uid}`, JSON.stringify(operations));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedUserProfile(uid) {
  if (!uid) return null;
  if (profileMemoryCache.has(uid)) return profileMemoryCache.get(uid);
  try {
    const raw = sessionStorage.getItem(`${PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    profileMemoryCache.set(uid, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function setCachedUserProfile(uid, profile) {
  if (!uid || !profile) return;
  profileMemoryCache.set(uid, profile);
  try {
    sessionStorage.setItem(`${PROFILE_PREFIX}${uid}`, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearUserCache(uid) {
  if (uid) {
    opsMemoryCache.delete(uid);
    profileMemoryCache.delete(uid);
    try {
      sessionStorage.removeItem(`${OPS_PREFIX}${uid}`);
      sessionStorage.removeItem(`${PROFILE_PREFIX}${uid}`);
    } catch {
      // Ignore
    }
  } else {
    opsMemoryCache.clear();
    profileMemoryCache.clear();
  }
}
