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
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../config/firebase';
import { ensureUserDocument, updateUserPreferences } from '../services/firestoreHistory';
import { clearUserCache, getCachedUserProfile } from '../services/userCache';

const AuthContext = createContext(null);

const DEFAULT_MEMBERSHIP = {
  plan: 'FREE',
  subscription_type: 'free',
  lifetime_access: false,
  membership_status: 'active',
  limits: {
    maxBatchFiles: 10,
    maxFileSizeMb: 25,
    dailyQuota: 20,
    historyLimit: 25,
    videoCompression: false,
    customControls: false,
    advancedResolution: false,
    advancedConversion: false,
    priorityProcessing: false,
  },
  usage: {
    todayCount: 0,
    dailyQuota: 20,
    remainingToday: 20,
    limitReached: false,
    quotaRestored: false,
    resetAt: null,
    serverTime: null,
    totalFilesProcessed: 0,
    totalBytesProcessed: 0,
    compressionOps: 0,
    conversionOps: 0,
    videoOps: 0,
    batchOps: 0,
  },
  payments: [],
};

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
      return `Popup was blocked by your browser. Redirecting to Google Sign-In...${suffix}`;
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

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [membership, setMembership] = useState(DEFAULT_MEMBERSHIP);
  const [membershipLoading, setMembershipLoading] = useState(false);
  const [membershipLoaded, setMembershipLoaded] = useState(false);
  const [membershipError, setMembershipError] = useState(null);
  const [authRedirectError, setAuthRedirectError] = useState(null);
  const [loading, setLoading] = useState(true);
  const googleInFlightRef = useRef(false);

  const refreshMembership = async (firebaseUser = auth?.currentUser) => {
    if (!firebaseUser) {
      setMembership(DEFAULT_MEMBERSHIP);
      setMembershipLoading(false);
      setMembershipLoaded(false);
      setMembershipError(null);
      return DEFAULT_MEMBERSHIP;
    }
    setMembershipLoading(true);
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/membership', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Failed to load account quota (${res.status}).`);
      }
      const data = await res.json();
      setMembership(data);
      setMembershipLoaded(true);
      setMembershipError(null);
      return data;
    } catch (err) {
      setMembershipError(err?.message || 'Unable to verify account quota.');
      return null;
    } finally {
      setMembershipLoading(false);
    }
  };

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    let redirectSettled = false;
    let authSettled = false;
    const finishInitialLoading = () => {
      if (redirectSettled && authSettled) {
        setLoading(false);
      }
    };

    const redirectTimeout = setTimeout(() => {
      redirectSettled = true;
      finishInitialLoading();
    }, 2500);

    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user) {
          console.info('[AuthDiag] getRedirectResult returned user:', {
            uid: result.user.uid,
            emailVerified: result.user.emailVerified,
          });
          ensureUserDocument(result.user).catch(() => {});
        }
      })
      .catch((err) => {
        console.error('[AuthDiag] getRedirectResult error:', err?.code || err?.message);
        if (err?.code && err.code !== 'auth/no-current-user') {
          setAuthRedirectError(mapFirebaseError(err));
        }
      })
      .finally(() => {
        clearTimeout(redirectTimeout);
        redirectSettled = true;
        finishInitialLoading();
      });

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      authSettled = true;
      if (firebaseUser) {
        const isGoogleProvider = firebaseUser.providerData?.some(
          (p) => p?.providerId === 'google.com'
        );
        console.info('[AuthDiag] onAuthStateChanged signed in:', {
          uid: firebaseUser.uid,
          emailVerified: firebaseUser.emailVerified,
          isGoogleProvider: Boolean(isGoogleProvider),
        });
        setUser({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
          emailVerified: Boolean(firebaseUser.emailVerified || isGoogleProvider),
          photoURL: firebaseUser.photoURL,
          raw: firebaseUser,
        });
        // Reuse cached profile immediately and unblock ProtectedRoute without waiting for Firestore
        const cachedProfile = getCachedUserProfile(firebaseUser.uid);
        if (cachedProfile) setUserProfile(cachedProfile);
        setLoading(false);

        ensureUserDocument(firebaseUser)
          .then((profile) => {
            if (profile) setUserProfile(profile);
          })
          .catch(() => {});

        setMembershipLoaded(false);
        setMembershipError(null);
        setMembershipLoading(true);
        refreshMembership(firebaseUser);
      } else {
        console.info('[AuthDiag] onAuthStateChanged: signed out');
        setUser(null);
        setUserProfile(null);
        setMembership(DEFAULT_MEMBERSHIP);
        setMembershipLoaded(false);
        setMembershipError(null);
        setMembershipLoading(false);
        finishInitialLoading();
      }
    });

    return () => unsubscribe();
  }, []);

  // Re-fetch authoritative quota whenever the user returns to an inactive tab or window
  useEffect(() => {
    if (!user) return undefined;
    let lastRefresh = 0;
    const syncOnReturn = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastRefresh < 2000) return;
      lastRefresh = now;
      refreshMembership().catch(() => {});
      if (!user.emailVerified) {
        refreshUserStatus().catch(() => {});
      }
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
    console.info('[AuthDiag] Starting Google signInWithPopup');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const isGoogleProvider = cred.user.providerData?.some(
        (p) => p?.providerId === 'google.com'
      );
      console.info('[AuthDiag] Google popup completed:', {
        uid: cred.user?.uid,
        emailVerified: cred.user?.emailVerified,
        isGoogleProvider: Boolean(isGoogleProvider),
        providerId: cred?.providerId || null,
        hasOAuthCredential: Boolean(oauthCred),
      });
      setUser({
        uid: cred.user.uid,
        email: cred.user.email,
        name: cred.user.displayName || cred.user.email?.split('@')[0] || 'User',
        emailVerified: Boolean(cred.user.emailVerified || isGoogleProvider),
        photoURL: cred.user.photoURL,
        raw: cred.user,
      });
      setLoading(false);
      // Sync Firestore profile in background so slow/blocked Firestore never stalls login redirect
      ensureUserDocument(cred.user).catch(() => {});
      return cred.user;
    } catch (err) {
      const code = err?.code || '';
      console.error('[AuthDiag] Google sign-in error:', code || err?.message);
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported'
      ) {
        console.info('[AuthDiag] Falling back to signInWithRedirect');
        await signInWithRedirect(auth, googleProvider);
        return { redirected: true };
      }
      throw new Error(mapFirebaseError(err));
    } finally {
      googleInFlightRef.current = false;
    }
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
      refreshMembership(fresh).catch(() => {});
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

  const updateProfile = async ({ name, newPassword, preferences }) => {
    requireConfigured();
    if (!auth.currentUser) throw new Error('Not authenticated.');
    try {
      if (name && name.trim().length >= 2) {
        await firebaseUpdateProfile(auth.currentUser, { displayName: name.trim() });
        await updateUserPreferences(auth.currentUser.uid, { name: name.trim() });
      }
      if (preferences) {
        await updateUserPreferences(auth.currentUser.uid, { preferences });
      }
      if (newPassword) {
        await updatePassword(auth.currentUser, newPassword);
      }
      setUser((prev) =>
        prev ? { ...prev, name: name?.trim() || prev.name } : prev
      );
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const logout = async () => {
    const currentUid = auth?.currentUser?.uid || user?.uid;
    clearUserCache(currentUid);
    setUser(null);
    setUserProfile(null);
    setMembership(DEFAULT_MEMBERSHIP);
    setMembershipLoaded(false);
    setMembershipError(null);
    setMembershipLoading(false);
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    }
  };

  const isPro = Boolean(membership?.lifetime_access && membership?.plan === 'PRO');

  const callQuotaEndpoint = async (endpoint, payload) => {
    const firebaseUser = auth?.currentUser;
    if (!firebaseUser) {
      if (payload.operationType === 'video') {
        const err = new Error('Video compression is a Lifetime Pro feature ($6.99 one-time payment).');
        err.code = 'PRO_REQUIRED';
        err.feature = 'Video Compression';
        throw err;
      }
      if (payload.usesAdvanced) {
        const err = new Error('Advanced compression & conversion controls require Lifetime Pro ($6.99 one-time).');
        err.code = 'PRO_REQUIRED';
        err.feature = 'Advanced Compression Controls';
        throw err;
      }
      if ((payload.count || 1) > DEFAULT_MEMBERSHIP.limits.maxBatchFiles) {
        const err = new Error(`Free plan allows up to ${DEFAULT_MEMBERSHIP.limits.maxBatchFiles} files per batch.`);
        err.code = 'BATCH_LIMIT_EXCEEDED';
        err.feature = `Batch Processing (up to ${DEFAULT_MEMBERSHIP.limits.maxBatchFiles} files)`;
        throw err;
      }
      return membership;
    }

    const idToken = await firebaseUser.getIdToken();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Quota or plan restriction reached.');
      err.code = data.code || (res.status === 429 ? 'QUOTA_EXCEEDED' : 'PRO_REQUIRED');
      err.feature = data.feature || 'Pro Feature';
      err.nextAvailableAt = data.nextAvailableAt || null;
      err.serverTime = data.serverTime || null;
      throw err;
    }
    setMembership(data);
    setMembershipLoaded(true);
    setMembershipError(null);
    return data;
  };

  const checkQuota = async ({
    count = 1,
    maxSingleFileBytes = 0,
    operationType = 'compression',
    usesAdvanced = false,
  } = {}) => {
    return callQuotaEndpoint('/api/membership/check-quota', {
      count,
      maxSingleFileBytes,
      operationType,
      usesAdvanced,
    });
  };

  const recordUsage = async ({
    operationId = '',
    count = 1,
    bytes = 0,
    maxSingleFileBytes = 0,
    operationType = 'compression',
    isBatch = false,
    usesAdvanced = false,
  } = {}) => {
    return callQuotaEndpoint('/api/membership/record-usage', {
      operationId:
        operationId ||
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
      count,
      bytes,
      maxSingleFileBytes,
      operationType,
      isBatch,
      usesAdvanced,
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        membership,
        membershipLoading,
        membershipLoaded,
        membershipError,
        isPro,
        refreshMembership,
        checkQuota,
        recordUsage,
        loading,
        authRedirectError,
        isFirebaseConfigured,
        login,
        register,
        loginWithGoogle,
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
