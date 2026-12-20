import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import PageShell from './PageShell';
import { useAuth } from '../context/AuthContext';
import { auth } from '../config/firebase';

export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <PageShell>
        <div className="flex-1 flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-[#f24e1e]" />
        </div>
      </PageShell>
    );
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
    return (
      <PageShell>
        <div className="flex-1 flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-[#f24e1e]" />
        </div>
      </PageShell>
    );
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
