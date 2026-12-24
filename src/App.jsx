import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import { PwaProvider } from './context/PwaContext';
import PwaUpdateBanner from './components/PwaUpdateBanner';
import { ProtectedRoute, GuestOnlyRoute } from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import { prefetchAuthRoutes } from './utils/prefetchRoutes';
import { playGlobalClickSound } from './utils/uiSound';

// Route-level code splitting: load secondary pages on demand
const DevelopersPage = lazy(() => import('./pages/DevelopersPage'));
const GlossaryPage = lazy(() => import('./pages/GlossaryPage'));
const StatusPage = lazy(() => import('./pages/StatusPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const SignupPage = lazy(() => import('./pages/SignupPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const FolderDetailPage = lazy(() => import('./pages/FolderDetailPage'));
const CompressPage = lazy(() => import('./pages/CompressPage'));
const ConvertPage = lazy(() => import('./pages/ConvertPage'));
const ToolsPage = lazy(() => import('./pages/ToolsPage'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const QuickDropPage = lazy(() => import('./pages/QuickDropPage'));

function RouteFallback() {
  return (
    <div className="vibrant-page-bg w-full flex items-center justify-center p-4 min-h-screen">
      <div className="central-panel rounded-[22px] w-[92%] max-w-[1360px] min-h-[75vh] flex items-center justify-center">
        <div className="w-7 h-7 rounded-full border-2 border-[#f24e1e] border-t-transparent animate-spin" />
      </div>
    </div>
  );
}

function AuthRoutePrefetcher() {
  const { user } = useAuth();
  useEffect(() => {
    if (user?.uid) {
      prefetchAuthRoutes();
    }
  }, [user?.uid]);
  return null;
}

const INTERACTIVE_SELECTOR =
  'button, a[href], [role="button"], [role="menuitem"], [role="tab"], select, input[type="checkbox"], input[type="radio"], label';

function isElementDisabled(el) {
  if (!el) return true;
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return true;
  if (el.closest('[disabled], [aria-disabled="true"]')) return true;
  return false;
}

function GlobalClickSoundListener() {
  useEffect(() => {
    const onClick = (e) => {
      if (!e.isTrusted) return;
      const target = e.target instanceof Element ? e.target.closest(INTERACTIVE_SELECTOR) : null;
      if (!target || isElementDisabled(target)) return;
      playGlobalClickSound();
    };

    const onKeyDown = (e) => {
      if (!e.isTrusted || e.repeat) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = e.target instanceof Element ? e.target.closest('[role="button"], [role="menuitem"], [role="tab"]') : null;
      if (!target || target.matches('button, a') || isElementDisabled(target)) return;
      playGlobalClickSound();
    };

    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SettingsProvider>
          <PwaProvider>
            <BrowserRouter>
              <GlobalClickSoundListener />
              <AuthRoutePrefetcher />
              <PwaUpdateBanner />
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/home" element={<HomePage />} />
                <Route path="/developers" element={<DevelopersPage />} />
                <Route path="/glossary" element={<GlossaryPage />} />
                <Route path="/status" element={<StatusPage />} />
                <Route path="/pricing" element={<Navigate to="/" replace />} />
                <Route path="/compress" element={<CompressPage />} />
                <Route path="/convert" element={<ConvertPage />} />
                <Route path="/tools" element={<ToolsPage />} />
                <Route path="/quickdrop" element={<QuickDropPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />

                <Route
                  path="/login"
                  element={
                    <GuestOnlyRoute>
                      <LoginPage />
                    </GuestOnlyRoute>
                  }
                />
                <Route
                  path="/signup"
                  element={
                    <GuestOnlyRoute>
                      <SignupPage />
                    </GuestOnlyRoute>
                  }
                />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/verify-email" element={<VerifyEmailPage />} />

                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/folder/:folderId"
                  element={
                    <ProtectedRoute>
                      <FolderDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/history"
                  element={
                    <ProtectedRoute>
                      <HistoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/membership" element={<Navigate to="/" replace />} />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
          </PwaProvider>
        </SettingsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
