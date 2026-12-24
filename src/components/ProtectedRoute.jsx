import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { CompressorLogoMark } from './CompressorLogo';
import { useAuth } from '../context/AuthContext';
import { auth } from '../config/firebase';

function BrandedAuthLoader() {
  return (
    <div
      role="status"
      aria-label="Restoring session"
      className="min-h-screen w-full flex flex-col items-center justify-center p-6 bg-[#fffaf7] dark:bg-[#090b10] text-[#1e1a17] dark:text-slate-100"
      style={{
        backgroundImage:
          'radial-gradient(circle at 22% 22%, rgba(255, 138, 76, 0.16) 0%, transparent 46%), radial-gradient(circle at 80% 78%, rgba(168, 85, 247, 0.12) 0%, transparent 48%)',
      }}
    >
      <div className="relative flex flex-col items-center text-center">
        <CompressorLogoMark className="w-16 h-16 animate-pulse motion-reduce:animate-none" />
        <p className="mt-4 font-bold text-2xl tracking-tight brand-wordmark">Compressor</p>
        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          Compress. Convert. Share.
        </p>
        <div className="mt-5 w-36 h-1 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#ff6d00] via-[#f4511e] to-[#9333ea] animate-indeterminate-bar" />
        </div>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <BrandedAuthLoader />;
  }

  if (!user) {
    if (import.meta.env.DEV) {
      console.info('[AuthDiag] ProtectedRoute: no user, redirecting to /login', {
        from: location.pathname,
        hasAuthCurrentUser: Boolean(auth?.currentUser?.uid),
      });
    }
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!user.emailVerified) {
    if (import.meta.env.DEV) {
      console.info('[AuthDiag] ProtectedRoute: unverified user, redirecting to /verify-email', {
        uid: user.uid,
      });
    }
    return <Navigate to="/verify-email" state={{ from: location.pathname }} replace />;
  }

  return children;
}

export function GuestOnlyRoute({ children }) {
  const { user, loading, holdAuthRedirect } = useAuth();

  if (loading) {
    return <BrandedAuthLoader />;
  }

  if (user && !holdAuthRedirect) {
    const dest = user.emailVerified ? '/dashboard' : '/verify-email';
    if (import.meta.env.DEV) {
      console.info('[AuthDiag] GuestOnlyRoute: authenticated user redirecting to', dest, {
        uid: user.uid,
      });
    }
    return <Navigate to={dest} replace />;
  }

  return children;
}
