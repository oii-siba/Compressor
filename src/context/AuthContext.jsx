import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  sendEmailVerification,
  applyActionCode,
  updateProfile as firebaseUpdateProfile,
  updatePassword,
  GoogleAuthProvider,
  linkWithCredential,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import {
  auth,
  deleteFirebaseSlot,
  getFirebaseSlot,
  googleProvider,
  isFirebaseConfigured,
  setActiveFirebaseSlot,
} from '../config/firebase';
import { ensureUserDocument, updateUserPreferences } from '../services/firestoreHistory';
import { clearUserCache, getCachedUserProfile } from '../services/userCache';

const SAVED_ACCOUNTS_KEY = 'compressor_saved_accounts_v1';
const MAX_SAVED_ACCOUNTS = 6;

function loadSavedAccountStore() {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return { activeSlotId: 'default', accounts: [] };
    const parsed = JSON.parse(raw);
    const accounts = Array.isArray(parsed?.accounts)
      ? parsed.accounts.filter((a) => a && a.slotId && a.uid)
      : [];
    const activeSlotId =
      typeof parsed?.activeSlotId === 'string' && parsed.activeSlotId
        ? parsed.activeSlotId
        : 'default';
    return { activeSlotId, accounts };
  } catch {
    return { activeSlotId: 'default', accounts: [] };
  }
}

function persistSavedAccountStore(activeSlotId, accounts) {
  try {
    const sanitized = (accounts || []).slice(0, MAX_SAVED_ACCOUNTS).map((a) => ({
      slotId: String(a.slotId),
      uid: String(a.uid),
      email: String(a.email || ''),
      name: String(a.name || 'User'),
      photoURL: a.photoURL || null,
      providerId: a.providerId || 'password',
      lastActiveAt: Number(a.lastActiveAt || Date.now()),
    }));
    localStorage.setItem(
      SAVED_ACCOUNTS_KEY,
      JSON.stringify({
        activeSlotId: activeSlotId || 'default',
        accounts: sanitized,
      })
    );
  } catch {
    // Ignore storage errors
  }
}

function buildUserObject(firebaseUser) {
  if (!firebaseUser) return null;
  const isGoogleProvider = firebaseUser.providerData?.some(
    (p) => p?.providerId === 'google.com'
  );
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
    emailVerified: Boolean(firebaseUser.emailVerified || isGoogleProvider),
    photoURL: firebaseUser.photoURL,
    raw: firebaseUser,
  };
}

function buildAccountMeta(firebaseUser, slotId) {
  const isGoogleProvider = firebaseUser.providerData?.some(
    (p) => p?.providerId === 'google.com'
  );
  return {
    slotId,
    uid: firebaseUser.uid,
    email: firebaseUser.email || '',
    name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
    photoURL: firebaseUser.photoURL || null,
    providerId: isGoogleProvider ? 'google.com' : 'password',
    lastActiveAt: Date.now(),
  };
}

const AuthContext = createContext(null);

function mapFirebaseError(err) {
  const code = err?.code || '';
  const suffix = code ? ` (${code})` : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return `An account with this email already exists.${suffix}`;
    case 'auth/invalid-email':
      return `Please enter a valid email address.${suffix}`;
    case 'auth/weak-password':
      return `Password must be at least 6 characters.${suffix}`;
    case 'auth/user-not-found':
      return `No account found with this email address.${suffix}`;
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return `Invalid email or password.${suffix}`;
    case 'auth/network-request-failed':
      return `Network error. Please check your internet connection and try again.${suffix}`;
    case 'auth/too-many-requests':
      return `Too many requests. Please wait a few minutes before trying again.${suffix}`;
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return `Google sign-in popup was closed before completion.${suffix}`;
    case 'auth/popup-blocked':
      return `Your browser blocked the Google Sign-In popup. Please allow popups for this site in your browser address bar and try again.${suffix}`;
    case 'auth/internal-error':
      return `Google Sign-In encountered an internal browser error. Please allow popups and third-party cookies for Firebase Auth, or disable strict tracker blockers for this site.${suffix}`;
    case 'auth/unauthorized-domain':
      return `This domain is not authorized in Firebase Console. Add it under Authentication → Settings → Authorized domains.${suffix}`;
    case 'auth/account-exists-with-different-credential':
      return `An account already exists with this email using a different sign-in method.${suffix}`;
    case 'auth/requires-recent-login':
      return `For security, please sign out and sign in again before changing your password.${suffix}`;
    case 'auth/expired-action-code':
      return `This verification link has expired. Please request a new verification email.${suffix}`;
    case 'auth/invalid-action-code':
      return `This verification link is invalid or has already been used.${suffix}`;
    default:
      return `${err?.message || 'Authentication error occurred.'}${code && !String(err?.message || '').includes(code) ? suffix : ''}`;
  }
}

const GOOGLE_REDIRECT_MARKER = 'compressor_google_redirect_pending';

function setGoogleRedirectMarker(triggerCode) {
  try {
    sessionStorage.setItem(
      GOOGLE_REDIRECT_MARKER,
      JSON.stringify({ triggerCode: triggerCode || 'redirect', startedAt: Date.now() })
    );
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function consumeGoogleRedirectMarker() {
  try {
    const raw = sessionStorage.getItem(GOOGLE_REDIRECT_MARKER);
    if (!raw) return null;
    sessionStorage.removeItem(GOOGLE_REDIRECT_MARKER);
    return JSON.parse(raw);
  } catch {
    try {
      sessionStorage.removeItem(GOOGLE_REDIRECT_MARKER);
    } catch {
      // Ignore storage errors
    }
    return { triggerCode: 'redirect' };
  }
}

function clearGoogleRedirectMarker() {
  try {
    sessionStorage.removeItem(GOOGLE_REDIRECT_MARKER);
  } catch {
    // Ignore storage errors
  }
}

const devDiag = (...args) => {
  if (import.meta.env.DEV) {
    console.info('[AuthDiag]', ...args);
  }
};

const devDiagError = (...args) => {
  if (import.meta.env.DEV) {
    console.error('[AuthDiag]', ...args);
  }
};

export function AuthProvider({ children }) {
  const initialStoreRef = useRef(null);
  if (!initialStoreRef.current) {
    initialStoreRef.current = loadSavedAccountStore();
    if (isFirebaseConfigured) {
      setActiveFirebaseSlot(initialStoreRef.current.activeSlotId || 'default');
    }
  }

  const [activeSlotId, setActiveSlotId] = useState(
    () => initialStoreRef.current.activeSlotId || 'default'
  );
  const [savedAccounts, setSavedAccounts] = useState(
    () => initialStoreRef.current.accounts || []
  );
  const [slotSessionValidity, setSlotSessionValidity] = useState({});
  const [accountSwitchLoading, setAccountSwitchLoading] = useState(false);
  const [accountNotice, setAccountNotice] = useState(null);
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authRedirectError, setAuthRedirectError] = useState(null);
  const [pendingGoogleLink, setPendingGoogleLink] = useState(null);
  const [holdAuthRedirect, setHoldAuthRedirect] = useState(false);
  const [loading, setLoading] = useState(true);
  const googleInFlightRef = useRef(false);
  const redirectCheckedRef = useRef(false);

  const upsertSavedAccount = (firebaseUser, slotId) => {
    if (!firebaseUser?.uid) return;
    const meta = buildAccountMeta(firebaseUser, slotId);
    setSavedAccounts((prev) => {
      const filtered = prev.filter((a) => a.uid !== meta.uid && a.slotId !== slotId);
      const next = [meta, ...filtered].slice(0, MAX_SAVED_ACCOUNTS);
      persistSavedAccountStore(slotId, next);
      return next;
    });
    setSlotSessionValidity((prev) => ({ ...prev, [slotId]: true }));
  };

  useEffect(() => {
    persistSavedAccountStore(activeSlotId, savedAccounts);
  }, [activeSlotId, savedAccounts]);

  // Verify non-active saved account slots in the background on mount
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const otherSlots = (initialStoreRef.current?.accounts || []).filter(
      (a) => a.slotId && a.slotId !== activeSlotId
    );
    otherSlots.forEach(async (acc) => {
      const slot = getFirebaseSlot(acc.slotId);
      if (!slot?.auth) return;
      try {
        if (typeof slot.auth.authStateReady === 'function') {
          await slot.auth.authStateReady();
        }
        const valid = Boolean(slot.auth.currentUser && slot.auth.currentUser.uid === acc.uid);
        setSlotSessionValidity((prev) => ({ ...prev, [acc.slotId]: valid }));
        if (valid && slot.auth.currentUser) {
          const freshMeta = buildAccountMeta(slot.auth.currentUser, acc.slotId);
          setSavedAccounts((prev) =>
            prev.map((item) =>
              item.slotId === acc.slotId ? { ...item, ...freshMeta, lastActiveAt: item.lastActiveAt } : item
            )
          );
        }
      } catch {
        setSlotSessionValidity((prev) => ({ ...prev, [acc.slotId]: false }));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const slot = getFirebaseSlot(activeSlotId);
    const activeAuth = slot?.auth;
    if (!isFirebaseConfigured || !activeAuth) {
      setLoading(false);
      return;
    }

    setActiveFirebaseSlot(activeSlotId);

    let isMounted = true;
    let redirectSettled = redirectCheckedRef.current || activeSlotId !== 'default';
    let authSettled = false;
    const finishInitialLoading = () => {
      if (isMounted && redirectSettled && authSettled) {
        setLoading(false);
      }
    };

    let redirectTimeout = null;
    if (!redirectSettled) {
      redirectCheckedRef.current = true;
      redirectTimeout = setTimeout(() => {
        redirectSettled = true;
        finishInitialLoading();
      }, 5000);

      getRedirectResult(activeAuth)
        .then(async (result) => {
          if (!isMounted) return;
          if (result?.user) {
            clearGoogleRedirectMarker();
            const nextUser = buildUserObject(result.user);
            devDiag('getRedirectResult returned user:', {
              uid: result.user.uid,
              emailVerified: result.user.emailVerified,
              hasAuthCurrentUser: Boolean(activeAuth.currentUser?.uid),
            });
            setUser(nextUser);
            upsertSavedAccount(result.user, activeSlotId);
            setLoading(false);
            ensureUserDocument(result.user).catch(() => {});
          } else {
            const pendingRedirect = consumeGoogleRedirectMarker();
            devDiag('getRedirectResult returned null', {
              hasAuthCurrentUser: Boolean(activeAuth.currentUser?.uid),
              hadPendingRedirect: Boolean(pendingRedirect),
            });
            if (pendingRedirect && !activeAuth.currentUser) {
              setAuthRedirectError(
                `Google sign-in redirect did not complete because your browser blocked cross-origin session storage (${pendingRedirect.triggerCode || 'redirect'}). Please allow popups for this site and try again, or sign in with Email & Password.`
              );
            }
          }
        })
        .catch((err) => {
          clearGoogleRedirectMarker();
          devDiagError('getRedirectResult error:', err?.code || err?.message);
          if (err?.code === 'auth/account-exists-with-different-credential') {
            const pendingCred = GoogleAuthProvider.credentialFromError(err);
            const conflictEmail = err?.customData?.email || '';
            if (pendingCred) {
              setPendingGoogleLink({ email: conflictEmail, credential: pendingCred });
            }
          }
          if (err?.code && err.code !== 'auth/no-current-user') {
            setAuthRedirectError(mapFirebaseError(err));
          }
        })
        .finally(() => {
          clearTimeout(redirectTimeout);
          redirectSettled = true;
          finishInitialLoading();
        });
    }

    const unsubscribe = onAuthStateChanged(activeAuth, (firebaseUser) => {
      authSettled = true;
      if (firebaseUser) {
        const nextUser = buildUserObject(firebaseUser);
        devDiag('onAuthStateChanged signed in:', {
          uid: firebaseUser.uid,
          slotId: activeSlotId,
          emailVerified: firebaseUser.emailVerified,
          hasAuthCurrentUser: Boolean(activeAuth.currentUser?.uid),
        });
        setUser(nextUser);
        upsertSavedAccount(firebaseUser, activeSlotId);
        // Reuse cached profile immediately and unblock ProtectedRoute without waiting for Firestore
        const cachedProfile = getCachedUserProfile(firebaseUser.uid);
        if (cachedProfile) setUserProfile(cachedProfile);
        setLoading(false);

        ensureUserDocument(firebaseUser)
          .then((profile) => {
            if (profile) setUserProfile(profile);
          })
          .catch(() => {});
      } else {
        devDiag('onAuthStateChanged: signed out', {
          slotId: activeSlotId,
          hasAuthCurrentUser: Boolean(activeAuth.currentUser?.uid),
        });
        if (isMounted && !activeAuth.currentUser) {
          setUser(null);
          setUserProfile(null);
        }
        finishInitialLoading();
      }
    });

    return () => {
      isMounted = false;
      if (redirectTimeout) clearTimeout(redirectTimeout);
      unsubscribe();
    };
  }, [activeSlotId]);

  useEffect(() => {
    if (!user || user.emailVerified) return undefined;
    let lastRefresh = 0;
    const syncOnReturn = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastRefresh < 2000) return;
      lastRefresh = now;
      refreshUserStatus().catch(() => {});
    };
    document.addEventListener('visibilitychange', syncOnReturn);
    window.addEventListener('focus', syncOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', syncOnReturn);
      window.removeEventListener('focus', syncOnReturn);
    };
  }, [user?.uid, user?.emailVerified]);

  const requireConfigured = () => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error(
        'Firebase is not configured. Add your VITE_FIREBASE_* keys to .env (see .env.example).'
      );
    }
  };

  const login = async (email, password, remember = true) => {
    requireConfigured();
    try {
      await setPersistence(
        auth,
        remember ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithEmailAndPassword(auth, email, password);
      return cred.user;
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const register = async (name, email, password) => {
    requireConfigured();
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await firebaseUpdateProfile(cred.user, { displayName: name.trim() });
      await ensureUserDocument(cred.user, { name: name.trim() });

      let verificationSent = false;
      let verificationMessage = '';
      try {
        await sendEmailVerification(cred.user, {
          url: `${window.location.origin}/verify-email`,
          handleCodeInApp: false,
        });
        verificationSent = true;
        verificationMessage =
          'Verification email sent! Please check your inbox and Spam folder.';
      } catch (emailErr) {
        verificationSent = false;
        verificationMessage = mapFirebaseError(emailErr);
      }

      setUser({
        uid: cred.user.uid,
        email: cred.user.email,
        name: name.trim(),
        emailVerified: cred.user.emailVerified,
        photoURL: cred.user.photoURL,
        raw: cred.user,
      });
      return { user: cred.user, verificationSent, verificationMessage };
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const loginWithGoogle = async () => {
    requireConfigured();
    if (googleInFlightRef.current) return null;
    googleInFlightRef.current = true;
    setAuthRedirectError(null);
    setPendingGoogleLink(null);
    devDiag('Starting Google signInWithPopup');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const isGoogleProvider = cred.user.providerData?.some(
        (p) => p?.providerId === 'google.com'
      );
      devDiag('Google popup completed:', {
        uid: cred.user?.uid,
        emailVerified: cred.user?.emailVerified,
        isGoogleProvider: Boolean(isGoogleProvider),
        providerId: cred?.providerId || null,
        hasOAuthCredential: Boolean(oauthCred),
        hasAuthCurrentUser: Boolean(auth.currentUser?.uid),
      });
      setUser({
        uid: cred.user.uid,
        email: cred.user.email,
        name: cred.user.displayName || cred.user.email?.split('@')[0] || 'User',
        emailVerified: Boolean(cred.user.emailVerified || isGoogleProvider),
        photoURL: cred.user.photoURL,
        raw: cred.user,
      });
      setPersistence(auth, browserLocalPersistence).catch(() => {});
      setLoading(false);
      // Sync Firestore profile in background so slow/blocked Firestore never stalls login redirect
      ensureUserDocument(cred.user).catch(() => {});
      return cred.user;
    } catch (err) {
      const code = err?.code || '';
      devDiagError('Google sign-in error:', code || err?.message);
      if (code === 'auth/account-exists-with-different-credential') {
        const pendingCred = GoogleAuthProvider.credentialFromError(err);
        const conflictEmail = err?.customData?.email || '';
        if (pendingCred) {
          setPendingGoogleLink({ email: conflictEmail, credential: pendingCred });
        }
      }
      const shouldFallbackToRedirect =
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported';

      if (shouldFallbackToRedirect) {
        devDiag('Falling back to signInWithRedirect due to:', code);
        setGoogleRedirectMarker(code);
        try {
          await signInWithRedirect(auth, googleProvider);
          return { redirected: true };
        } catch (redirectErr) {
          clearGoogleRedirectMarker();
          throw new Error(mapFirebaseError(redirectErr));
        }
      }
      throw new Error(mapFirebaseError(err));
    } finally {
      googleInFlightRef.current = false;
    }
  };

  const linkPendingGoogleWithPassword = async (email, password) => {
    requireConfigured();
    if (!pendingGoogleLink?.credential) {
      throw new Error('No pending Google credential to link. Please try Google Sign-In again.');
    }
    const targetEmail = (email || pendingGoogleLink.email || '').trim();
    if (!targetEmail || !password) {
      throw new Error('Please enter your email and existing password to link your Google account.');
    }
    try {
      const cred = await signInWithEmailAndPassword(auth, targetEmail, password);
      await linkWithCredential(cred.user, pendingGoogleLink.credential);
      await cred.user.reload().catch(() => {});
      setPendingGoogleLink(null);
      setAuthRedirectError(null);
      setUser({
        uid: cred.user.uid,
        email: cred.user.email,
        name: cred.user.displayName || cred.user.email?.split('@')[0] || 'User',
        emailVerified: true,
        photoURL: cred.user.photoURL,
        raw: cred.user,
      });
      ensureUserDocument(cred.user).catch(() => {});
      return cred.user;
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const clearPendingGoogleLink = () => {
    setPendingGoogleLink(null);
    setAuthRedirectError(null);
  };

  const resetPassword = async (email) => {
    requireConfigured();
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const resendVerification = async () => {
    requireConfigured();
    if (!auth.currentUser) throw new Error('No authenticated user.');

    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        await refreshUserStatus().catch(() => {});
        return {
          alreadyVerified: true,
          message: 'Your email address is already verified!',
        };
      }

      await sendEmailVerification(auth.currentUser, {
        url: `${window.location.origin}/verify-email`,
        handleCodeInApp: false,
      });
      return {
        ok: true,
        message: 'Verification email sent successfully. Please check your inbox and Spam folder.',
      };
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const refreshUserStatus = async () => {
    if (!isFirebaseConfigured || !auth?.currentUser) return false;
    await auth.currentUser.reload();
    const fresh = auth.currentUser;
    if (fresh.emailVerified) {
      await fresh.getIdToken(true).catch(() => {});
    }
    setUser((prev) =>
      prev
        ? {
            ...prev,
            emailVerified: fresh.emailVerified,
            name: fresh.displayName || prev.name,
            raw: fresh,
          }
        : prev
    );
    return fresh.emailVerified;
  };

  const verifyActionCode = async (oobCode) => {
    requireConfigured();
    if (!oobCode) throw new Error('Missing Firebase verification code.');
    try {
      await applyActionCode(auth, oobCode);
      if (auth.currentUser) {
        await refreshUserStatus();
      }
      return true;
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const withTimeout = (promise, ms = 15000, message = 'Operation timed out. Please try again.') => {
    let timerId = null;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timerId = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]).finally(() => {
      if (timerId) clearTimeout(timerId);
    });
  };

  const updateProfile = async ({ name, newPassword, preferences }) => {
    requireConfigured();
    if (!auth.currentUser) throw new Error('Not authenticated.');
    const trimmedName = name?.trim();
    try {
      if (trimmedName && trimmedName.length >= 2) {
        await withTimeout(
          firebaseUpdateProfile(auth.currentUser, { displayName: trimmedName }),
          15000,
          'Updating profile name timed out. Please try again.'
        );
      }

      const firestoreUpdates = {};
      if (trimmedName && trimmedName.length >= 2) {
        firestoreUpdates.name = trimmedName;
      }
      if (preferences) {
        firestoreUpdates.preferences = preferences;
      }
      if (Object.keys(firestoreUpdates).length > 0) {
        await updateUserPreferences(auth.currentUser.uid, firestoreUpdates);
      }

      if (newPassword) {
        await withTimeout(
          updatePassword(auth.currentUser, newPassword),
          15000,
          'Updating password timed out. Please try again.'
        );
      }

      setUser((prev) =>
        prev ? { ...prev, name: trimmedName || prev.name } : prev
      );
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              ...(trimmedName ? { name: trimmedName } : {}),
              ...(preferences ? { preferences: { ...(prev.preferences || {}), ...preferences } } : {}),
            }
          : prev
      );
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const allocateSlotForAdd = (reauthSlotId = null) => {
    if (reauthSlotId) return reauthSlotId;
    if (!user && savedAccounts.length === 0) return 'default';
    return `acct_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  };

  const finalizeAddedAccount = async (firebaseUser, targetSlotId) => {
    const existingByUid = savedAccounts.find((a) => a.uid === firebaseUser.uid);
    if (existingByUid && existingByUid.slotId !== targetSlotId) {
      // Account already exists in another slot; clean up temp slot without touching existing session
      const tempSlot = getFirebaseSlot(targetSlotId);
      if (tempSlot?.auth && targetSlotId !== activeSlotId) {
        await signOut(tempSlot.auth).catch(() => {});
      }
      await switchAccount(existingByUid.slotId);
      setAccountNotice({
        type: 'success',
        message: `Switched to ${firebaseUser.displayName || firebaseUser.email}`,
      });
      return existingByUid;
    }

    setUserProfile(null);
    setPendingGoogleLink(null);
    setAuthRedirectError(null);
    setActiveFirebaseSlot(targetSlotId);
    setActiveSlotId(targetSlotId);
    upsertSavedAccount(firebaseUser, targetSlotId);
    const nextUser = buildUserObject(firebaseUser);
    setUser(nextUser);
    ensureUserDocument(firebaseUser)
      .then((profile) => {
        if (profile) setUserProfile(profile);
      })
      .catch(() => {});
    setAccountNotice({
      type: 'success',
      message: `Added and switched to ${nextUser.name}`,
    });
    return buildAccountMeta(firebaseUser, targetSlotId);
  };

  const cleanupUnusedSlot = async (targetSlotId, reauthSlotId) => {
    if (
      !reauthSlotId &&
      targetSlotId &&
      targetSlotId !== 'default' &&
      targetSlotId !== activeSlotId &&
      !savedAccounts.some((a) => a.slotId === targetSlotId)
    ) {
      await deleteFirebaseSlot(targetSlotId);
    }
  };

  const addAccountWithEmail = async (email, password, remember = true, reauthSlotId = null) => {
    requireConfigured();
    const targetSlotId = allocateSlotForAdd(reauthSlotId);
    const slot = getFirebaseSlot(targetSlotId);
    if (!slot?.auth) throw new Error('Unable to initialize Firebase Auth slot.');
    setAccountSwitchLoading(true);
    try {
      await setPersistence(
        slot.auth,
        remember ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithEmailAndPassword(slot.auth, email.trim(), password);
      return await finalizeAddedAccount(cred.user, targetSlotId);
    } catch (err) {
      await cleanupUnusedSlot(targetSlotId, reauthSlotId);
      throw new Error(mapFirebaseError(err));
    } finally {
      setAccountSwitchLoading(false);
    }
  };

  const addAccountWithGoogle = async (reauthSlotId = null) => {
    requireConfigured();
    const targetSlotId = allocateSlotForAdd(reauthSlotId);
    const slot = getFirebaseSlot(targetSlotId);
    if (!slot?.auth) throw new Error('Unable to initialize Firebase Auth slot.');
    setAccountSwitchLoading(true);
    try {
      const cred = await signInWithPopup(slot.auth, googleProvider);
      await setPersistence(slot.auth, browserLocalPersistence).catch(() => {});
      return await finalizeAddedAccount(cred.user, targetSlotId);
    } catch (err) {
      await cleanupUnusedSlot(targetSlotId, reauthSlotId);
      throw new Error(mapFirebaseError(err));
    } finally {
      setAccountSwitchLoading(false);
    }
  };

  const switchAccount = async (targetSlotId) => {
    requireConfigured();
    if (!targetSlotId || targetSlotId === activeSlotId) return true;
    const slot = getFirebaseSlot(targetSlotId);
    if (!slot?.auth) {
      throw new Error('Selected account session is unavailable.');
    }
    setAccountSwitchLoading(true);
    try {
      if (typeof slot.auth.authStateReady === 'function') {
        await slot.auth.authStateReady();
      }
      const targetUser = slot.auth.currentUser;
      if (!targetUser) {
        setSlotSessionValidity((prev) => ({ ...prev, [targetSlotId]: false }));
        const meta = savedAccounts.find((a) => a.slotId === targetSlotId);
        throw new Error(
          `Session for ${meta?.email || 'this account'} has expired. Please sign in again.`
        );
      }
      setUserProfile(null);
      setPendingGoogleLink(null);
      setAuthRedirectError(null);
      setActiveFirebaseSlot(targetSlotId);
      setActiveSlotId(targetSlotId);
      upsertSavedAccount(targetUser, targetSlotId);
      const nextUser = buildUserObject(targetUser);
      setUser(nextUser);
      const cachedProfile = getCachedUserProfile(targetUser.uid);
      if (cachedProfile) setUserProfile(cachedProfile);
      ensureUserDocument(targetUser)
        .then((profile) => {
          if (profile) setUserProfile(profile);
        })
        .catch(() => {});
      setAccountNotice({
        type: 'success',
        message: `Switched to ${nextUser.name}`,
      });
      return true;
    } finally {
      setAccountSwitchLoading(false);
    }
  };

  const removeAccount = async (targetSlotId) => {
    const slot = getFirebaseSlot(targetSlotId);
    const targetAccount = savedAccounts.find((a) => a.slotId === targetSlotId);
    if (targetAccount?.uid) {
      clearUserCache(targetAccount.uid);
    }
    if (slot?.auth) {
      await signOut(slot.auth).catch(() => {});
    }

    const remaining = savedAccounts.filter((a) => a.slotId !== targetSlotId);
    setSavedAccounts(remaining);
    setSlotSessionValidity((prev) => {
      const next = { ...prev };
      delete next[targetSlotId];
      return next;
    });

    if (targetSlotId === activeSlotId) {
      setUserProfile(null);
      setPendingGoogleLink(null);
      setAuthRedirectError(null);
      // Try switching to another valid saved account, otherwise sign out cleanly
      let switched = false;
      for (const candidate of remaining) {
        const candSlot = getFirebaseSlot(candidate.slotId);
        if (candSlot?.auth?.currentUser) {
          setActiveFirebaseSlot(candidate.slotId);
          setActiveSlotId(candidate.slotId);
          setUser(buildUserObject(candSlot.auth.currentUser));
          switched = true;
          break;
        }
      }
      if (!switched) {
        setActiveFirebaseSlot('default');
        setActiveSlotId('default');
        setUser(null);
      }
    }
    setAccountNotice({
      type: 'success',
      message: `Removed ${targetAccount?.email || 'account'} from this device`,
    });
  };

  const logout = async () => {
    const uidsToClear = new Set([
      auth?.currentUser?.uid,
      user?.uid,
      ...savedAccounts.map((a) => a.uid),
    ]);
    uidsToClear.forEach((uid) => {
      if (uid) clearUserCache(uid);
    });
    clearGoogleRedirectMarker();
    setUser(null);
    setUserProfile(null);
    setPendingGoogleLink(null);
    setAuthRedirectError(null);
    setSavedAccounts([]);
    setSlotSessionValidity({});
    persistSavedAccountStore('default', []);

    if (isFirebaseConfigured) {
      const slotIds = Array.from(
        new Set(['default', activeSlotId, ...savedAccounts.map((a) => a.slotId)].filter(Boolean))
      );
      const defaultSlot = getFirebaseSlot('default');
      setActiveFirebaseSlot('default');
      await Promise.allSettled(
        slotIds.map(async (slotId) => {
          const slot = getFirebaseSlot(slotId);
          if (slot?.auth) {
            await signOut(slot.auth).catch(() => {});
          }
          if (slotId !== 'default') {
            await deleteFirebaseSlot(slotId);
          }
        })
      );
      if (defaultSlot?.auth) {
        setPersistence(defaultSlot.auth, browserLocalPersistence).catch(() => {});
      }
    }
    setActiveSlotId('default');
  };

  const accountsWithStatus = savedAccounts.map((acc) => ({
    ...acc,
    isActive: acc.slotId === activeSlotId,
    sessionValid:
      acc.slotId === activeSlotId
        ? Boolean(user)
        : slotSessionValidity[acc.slotId] !== false,
  }));

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        loading,
        activeSlotId,
        savedAccounts: accountsWithStatus,
        accountSwitchLoading,
        accountNotice,
        clearAccountNotice: () => setAccountNotice(null),
        authRedirectError,
        pendingGoogleLink,
        linkPendingGoogleWithPassword,
        clearPendingGoogleLink,
        holdAuthRedirect,
        setHoldAuthRedirect,
        isFirebaseConfigured,
        login,
        register,
        loginWithGoogle,
        addAccountWithEmail,
        addAccountWithGoogle,
        switchAccount,
        removeAccount,
        resetPassword,
        resendVerification,
        refreshUserStatus,
        verifyActionCode,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
