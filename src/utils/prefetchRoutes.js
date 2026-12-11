let prefetched = false;

export function prefetchAuthRoutes() {
  if (prefetched) return;
  prefetched = true;
  Promise.allSettled([
    import('../pages/DashboardPage'),
    import('../pages/ProfilePage'),
    import('../pages/SettingsPage'),
    import('../pages/HistoryPage'),
    import('../pages/FolderDetailPage'),
    import('../pages/MembershipPage'),
  ]);
}
