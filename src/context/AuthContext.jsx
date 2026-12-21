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
import { auth, googleProvider, isFirebaseConfigured } from '../config/firebase';
import { ensureUserDocument, updateUserPreferences } from '../services/firestoreHistory';
import { clearUserCache, getCachedUserProfile } from '../services/userCache';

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

function isMobileBrowser() {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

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
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authRedirectError, setAuthRedirectError] = useState(null);
  const [pendingGoogleLink, setPendingGoogleLink] = useState(null);
  const [holdAuthRedirect, setHoldAuthRedirect] = useState(false);
  const [loading, setLoading] = useState(true);
  const googleInFlightRef = useRef(false);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    let redirectSettled = false;
    let authSettled = false;
    const finishInitialLoading = () => {
      if (isMounted && redirectSettled && authSettled) {
        setLoading(false);
      }
    };

    const redirectTimeout = setTimeout(() => {
      redirectSettled = true;
      finishInitialLoading();
    }, 5000);

    getRedirectResult(auth)
      .then(async (result) => {
        if (!isMounted) return;
        if (result?.user) {
          clearGoogleRedirectMarker();
          const isGoogleProvider = result.user.providerData?.some(
            (p) => p?.providerId === 'google.com'
          );
          devDiag('getRedirectResult returned user:', {
            uid: result.user.uid,
            emailVerified: result.user.emailVerified,
            isGoogleProvider: Boolean(isGoogleProvider),
            hasAuthCurrentUser: Boolean(auth.currentUser?.uid),
          });
          setUser({
            uid: result.user.uid,
            email: result.user.email,
            name: result.user.displayName || result.user.email?.split('@')[0] || 'User',
            emailVerified: Boolean(result.user.emailVerified || isGoogleProvider),
            photoURL: result.user.photoURL,
            raw: result.user,
          });
          setLoading(false);
          ensureUserDocument(result.user).catch(() => {});
        } else {
          const pendingRedirect = consumeGoogleRedirectMarker();
          devDiag('getRedirectResult returned null', {
            hasAuthCurrentUser: Boolean(auth.currentUser?.uid),
            hadPendingRedirect: Boolean(pendingRedirect),
          });
          if (pendingRedirect && !auth.currentUser) {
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

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      authSettled = true;
      if (firebaseUser) {
        const isGoogleProvider = firebaseUser.providerData?.some(
          (p) => p?.providerId === 'google.com'
        );
        devDiag('onAuthStateChanged signed in:', {
          uid: firebaseUser.uid,
          emailVerified: firebaseUser.emailVerified,
          isGoogleProvider: Boolean(isGoogleProvider),
          hasAuthCurrentUser: Boolean(auth.currentUser?.uid),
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
      } else {
        devDiag('onAuthStateChanged: signed out', {
          hasAuthCurrentUser: Boolean(auth.currentUser?.uid),
        });
        if (isMounted && !auth.currentUser) {
          setUser(null);
          setUserProfile(null);
        }
        finishInitialLoading();
      }
    });

    return () => {
      isMounted = false;
      clearTimeout(redirectTimeout);
      unsubscribe();
    };
  }, []);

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
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported' ||
        (code === 'auth/popup-blocked' && isMobileBrowser());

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

  const logout = async () => {
    const currentUid = auth?.currentUser?.uid || user?.uid;
    clearUserCache(currentUid);
    clearGoogleRedirectMarker();
    setUser(null);
    setUserProfile(null);
    setPendingGoogleLink(null);
    setAuthRedirectError(null);
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        loading,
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
