import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  User,
  LayoutDashboard,
  Settings,
  History,
  LogOut,
  ChevronDown,
  FileArchive,
  RefreshCw,
  Code2,
  Send,
  Sun,
  Moon,
  UserPlus,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { CompressorLogoMark, CompressorWordmark } from './CompressorLogo';
import AccountSwitcherModal from './AccountSwitcherModal';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { prefetchAuthRoutes } from '../utils/prefetchRoutes';

const NAV_LINKS = [
  { label: 'Compressor', to: '/compress', icon: FileArchive },
  { label: 'Converter', to: '/convert', icon: RefreshCw },
  { label: 'Developers', to: '/developers', icon: Code2 },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dashboardMenuOpen, setDashboardMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [accountModal, setAccountModal] = useState({ open: false, mode: 'switch' });
  const [dotStyle, setDotStyle] = useState({ left: 0, visible: false });

  const navRef = useRef(null);
  const linkRefs = useRef({});
  const dashboardDropdownRef = useRef(null);
  const dropdownRef = useRef(null);
  const headerRef = useRef(null);
  const dashboardCloseTimerRef = useRef(null);
  const profileCloseTimerRef = useRef(null);

  const {
    user,
    loading: authLoading,
    logout,
    savedAccounts,
    accountNotice,
    clearAccountNotice,
  } = useAuth();

  useEffect(() => {
    if (!accountNotice) return undefined;
    const t = setTimeout(() => {
      clearAccountNotice();
    }, 3500);
    return () => clearTimeout(t);
  }, [accountNotice, clearAccountNotice]);
  const settingsCtx = useSettings();
  const isDark = settingsCtx?.settings?.theme === 'dark';
  const toggleTheme = () => {
    settingsCtx?.setSettings?.((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };
  const navigate = useNavigate();
  const location = useLocation();

  const isRouteActive = useCallback(
    (to) => {
      if (to === '/dashboard') {
        return location.pathname === '/dashboard' || location.pathname.startsWith('/dashboard/');
      }
      return location.pathname === to;
    },
    [location.pathname]
  );

  const activePath = (() => {
    const match = NAV_LINKS.find((l) => isRouteActive(l.to));
    if (match) return match.to;
    if (user && isRouteActive('/dashboard')) return '/dashboard';
    return null;
  })();

  const updateDotPosition = useCallback(() => {
    if (!activePath || !navRef.current) {
      setDotStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const activeEl = linkRefs.current[activePath];
    if (!activeEl || activeEl.offsetParent === null) {
      setDotStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const navRect = navRef.current.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    const centerLeft = elRect.left - navRect.left + elRect.width / 2;

    setDotStyle({ left: centerLeft, visible: true });
  }, [activePath]);

  useLayoutEffect(() => {
    updateDotPosition();
  }, [updateDotPosition, user]);

  useEffect(() => {
    window.addEventListener('resize', updateDotPosition);
    return () => window.removeEventListener('resize', updateDotPosition);
  }, [updateDotPosition]);

  useEffect(() => {
    setMobileOpen(false);
    setDashboardMenuOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (dashboardDropdownRef.current && !dashboardDropdownRef.current.contains(e.target)) {
        setDashboardMenuOpen(false);
      }
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setMobileOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setDashboardMenuOpen(false);
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
      if (dashboardCloseTimerRef.current) clearTimeout(dashboardCloseTimerRef.current);
      if (profileCloseTimerRef.current) clearTimeout(profileCloseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  const openDashboardMenu = () => {
    if (dashboardCloseTimerRef.current) {
      clearTimeout(dashboardCloseTimerRef.current);
      dashboardCloseTimerRef.current = null;
    }
    prefetchAuthRoutes();
    setProfileMenuOpen(false);
    setDashboardMenuOpen(true);
  };

  const scheduleCloseDashboardMenu = () => {
    if (dashboardCloseTimerRef.current) clearTimeout(dashboardCloseTimerRef.current);
    dashboardCloseTimerRef.current = setTimeout(() => {
      setDashboardMenuOpen(false);
    }, 140);
  };

  const openProfileMenu = () => {
    if (profileCloseTimerRef.current) {
      clearTimeout(profileCloseTimerRef.current);
      profileCloseTimerRef.current = null;
    }
    prefetchAuthRoutes();
    setDashboardMenuOpen(false);
    setProfileMenuOpen(true);
  };

  const scheduleCloseProfileMenu = () => {
    if (profileCloseTimerRef.current) clearTimeout(profileCloseTimerRef.current);
    profileCloseTimerRef.current = setTimeout(() => {
      setProfileMenuOpen(false);
    }, 140);
  };

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const getLinkClass = (to) => {
    const active = isRouteActive(to);
    return `relative py-1 text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ${
      active
        ? 'text-[#F4511E] font-semibold'
        : 'text-slate-600 dark:text-slate-300 hover:text-[#F4511E]/85'
    }`;
  };

  return (
    <header ref={headerRef} className="relative z-30 w-full flex justify-center pt-3.5 sm:pt-5 px-3 sm:px-6">
      <nav
        ref={navRef}
        aria-label="Primary navigation"
        className="relative w-full max-w-[920px] bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-full border border-white/80 dark:border-slate-700/80 ring-1 ring-orange-200/50 dark:ring-slate-700/60 shadow-[0_14px_40px_rgba(15,23,42,0.08),0_4px_22px_rgba(244,81,30,0.12)] px-4 sm:px-5 py-2 flex items-center justify-between gap-3"
      >
        {/* Single Moving Active Dot Indicator */}
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(${dotStyle.left - 2.5}px, 0, 0)`,
            opacity: dotStyle.visible ? 1 : 0,
            transition: prefersReducedMotion
              ? 'none'
              : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
          }}
          className="hidden lg:block pointer-events-none absolute bottom-[5px] left-0 w-[5px] h-[5px] rounded-full bg-[#F4511E]"
        />

        {/* Left: Custom Logo + Vector Wordmark */}
        <Link
          to="/"
          className="flex items-center gap-2 group focus:outline-none shrink-0"
          aria-label="compressor home"
        >
          <CompressorLogoMark className="w-7 h-7 sm:w-[30px] sm:h-[30px] transition-transform duration-200 group-hover:scale-105" />
          <CompressorWordmark className="h-[17px] sm:h-[21px] w-auto text-[#2d313c] dark:text-white" />
        </Link>

        {/* Center: Navigation Links */}
        <ul className="hidden lg:flex items-center gap-6 xl:gap-7">
          {NAV_LINKS.map((item) => (
            <li key={item.label}>
              <NavLink
                ref={(el) => {
                  linkRefs.current[item.to] = el;
                }}
                to={item.to}
                className={() => getLinkClass(item.to)}
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Right: Auth or Dashboard + Divider + Theme Toggle + Profile Dropdown */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          {authLoading && !user ? (
            <div
              aria-hidden="true"
              className="w-28 h-8 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse"
            />
          ) : user ? (
            <>
              <div
                className="relative"
                ref={dashboardDropdownRef}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') openDashboardMenu();
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') scheduleCloseDashboardMenu();
                }}
              >
                <NavLink
                  ref={(el) => {
                    linkRefs.current['/dashboard'] = el;
                  }}
                  to="/dashboard"
                  onFocus={prefetchAuthRoutes}
                  onClick={(e) => {
                    prefetchAuthRoutes();
                    if (
                      typeof window !== 'undefined' &&
                      window.matchMedia('(hover: none)').matches &&
                      !dashboardMenuOpen
                    ) {
                      e.preventDefault();
                      setProfileMenuOpen(false);
                      setDashboardMenuOpen(true);
                    } else {
                      setDashboardMenuOpen(false);
                    }
                  }}
                  aria-expanded={dashboardMenuOpen}
                  aria-haspopup="menu"
                  className={() => {
                    const active = isRouteActive('/dashboard');
                    return `relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-all duration-150 whitespace-nowrap ${
                      active
                        ? 'text-[#F4511E] bg-orange-100/90 dark:bg-orange-950/50 ring-1 ring-orange-300/80 dark:ring-orange-700/70 shadow-[0_2px_10px_rgba(244,81,30,0.14)]'
                        : 'text-[#e64a19] dark:text-orange-300 bg-orange-50/90 dark:bg-orange-950/30 ring-1 ring-orange-200/75 dark:ring-orange-800/50 hover:bg-orange-100/80 dark:hover:bg-orange-950/50'
                    }`;
                  }}
                >
                  <span className="inline-flex items-center gap-1">
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    <span>Dashboard</span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-80 transition-transform duration-200 ${
                        dashboardMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </NavLink>

                <div
                  role="menu"
                  aria-hidden={!dashboardMenuOpen}
                  className={`absolute left-0 top-full pt-2 w-48 z-50 transition-all duration-200 ease-out origin-top motion-reduce:transition-none motion-reduce:transform-none ${
                    dashboardMenuOpen
                      ? 'opacity-100 translate-y-0 scale-100 visible pointer-events-auto'
                      : 'opacity-0 -translate-y-1.5 scale-[0.98] invisible pointer-events-none'
                  }`}
                >
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl py-1.5">
                    <Link
                      to="/dashboard"
                      role="menuitem"
                      tabIndex={dashboardMenuOpen ? 0 : -1}
                      onClick={() => setDashboardMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <LayoutDashboard className="w-4 h-4 text-[#F4511E]" />
                      <span>Overview</span>
                    </Link>
                    <Link
                      to="/history"
                      role="menuitem"
                      tabIndex={dashboardMenuOpen ? 0 : -1}
                      onClick={() => setDashboardMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <History className="w-4 h-4 text-slate-400" />
                      <span>File History</span>
                    </Link>
                    <Link
                      to="/compress"
                      role="menuitem"
                      tabIndex={dashboardMenuOpen ? 0 : -1}
                      onClick={() => setDashboardMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <FileArchive className="w-4 h-4 text-slate-400" />
                      <span>Compressor</span>
                    </Link>
                    <Link
                      to="/convert"
                      role="menuitem"
                      tabIndex={dashboardMenuOpen ? 0 : -1}
                      onClick={() => setDashboardMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className="w-4 h-4 text-slate-400" />
                      <span>Converter</span>
                    </Link>
                    <Link
                      to="/quickdrop"
                      role="menuitem"
                      tabIndex={dashboardMenuOpen ? 0 : -1}
                      onClick={() => setDashboardMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Send className="w-4 h-4 text-[#F4511E]" />
                      <span>QuickDrop</span>
                    </Link>
                  </div>
                </div>
              </div>

              <span
                aria-hidden="true"
                className="h-5 w-px bg-slate-200/90 dark:bg-slate-700/80 mx-0.5"
              />

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center border border-slate-200/80 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 text-slate-600 dark:text-amber-300 hover:text-[#F4511E] dark:hover:text-amber-200 hover:border-orange-200 dark:hover:border-slate-600 transition-all active:scale-95"
              >
                {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>

              <div
                className="relative"
                ref={dropdownRef}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') openProfileMenu();
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') scheduleCloseProfileMenu();
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    prefetchAuthRoutes();
                    setDashboardMenuOpen(false);
                    setProfileMenuOpen((prev) => !prev);
                  }}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff6a2b] via-[#f4511e] to-[#ea3c12] hover:brightness-105 text-white text-[13px] font-semibold px-4 py-1.5 shadow-[0_6px_18px_rgba(244,81,30,0.36)] transition-all hover:-translate-y-[1px] active:scale-[0.98]"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.name}
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 rounded-full object-cover ring-1 ring-white/50 shrink-0"
                    />
                  ) : (
                    <User className="w-3.5 h-3.5" />
                  )}
                  <span className="max-w-[90px] truncate">{user.name.split(' ')[0]}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 opacity-90 transition-transform duration-200 ${
                      profileMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <div
                  role="menu"
                  aria-hidden={!profileMenuOpen}
                  className={`absolute right-0 top-full pt-2 w-60 z-50 transition-all duration-200 ease-out origin-top-right motion-reduce:transition-none motion-reduce:transform-none ${
                    profileMenuOpen
                      ? 'opacity-100 translate-y-0 scale-100 visible pointer-events-auto'
                      : 'opacity-0 -translate-y-1.5 scale-[0.98] invisible pointer-events-none'
                  }`}
                >
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
                      {user.photoURL ? (
                        <img
                          src={user.photoURL}
                          alt={user.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#ff6a2b] to-[#9333ea] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {user.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {user.email}
                        </p>
                      </div>
                    </div>
                    <Link
                      to="/profile"
                      role="menuitem"
                      tabIndex={profileMenuOpen ? 0 : -1}
                      onClick={() => {
                        setProfileMenuOpen(false);
                      }}
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <User className="w-4 h-4 text-slate-400" />
                      <span>Profile</span>
                    </Link>
                    <Link
                      to="/settings"
                      role="menuitem"
                      tabIndex={profileMenuOpen ? 0 : -1}
                      onClick={() => {
                        setProfileMenuOpen(false);
                      }}
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Settings className="w-4 h-4 text-[#F4511E]" />
                      <span>Settings</span>
                    </Link>
                    <Link
                      to="/history"
                      role="menuitem"
                      tabIndex={profileMenuOpen ? 0 : -1}
                      onClick={() => {
                        setProfileMenuOpen(false);
                      }}
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <History className="w-4 h-4 text-slate-400" />
                      <span>History</span>
                    </Link>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={profileMenuOpen ? 0 : -1}
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setAccountModal({ open: true, mode: 'switch' });
                      }}
                      className="w-full flex items-center justify-between gap-2 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        <Users className="w-4 h-4 text-slate-400" />
                        <span>Switch Account</span>
                      </span>
                      {savedAccounts.length > 1 && (
                        <span className="rounded-full bg-orange-50 dark:bg-orange-950/50 text-[#F4511E] px-1.5 py-0.5 text-[10px] font-bold">
                          {savedAccounts.length}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={profileMenuOpen ? 0 : -1}
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setAccountModal({ open: true, mode: 'add' });
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                    >
                      <UserPlus className="w-4 h-4 text-[#F4511E]" />
                      <span>Add Account</span>
                    </button>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={profileMenuOpen ? 0 : -1}
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate('/', { replace: true });
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#F4511E]/85 transition-colors px-2 py-1 whitespace-nowrap"
              >
                Sign In
              </Link>
              <span
                aria-hidden="true"
                className="h-5 w-px bg-slate-200/90 dark:bg-slate-700/80 mx-0.5"
              />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center border border-slate-200/80 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 text-slate-600 dark:text-amber-300 hover:text-[#F4511E] dark:hover:text-amber-200 hover:border-orange-200 dark:hover:border-slate-600 transition-all active:scale-95"
              >
                {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              <Link
                to="/signup"
                className="inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] hover:from-[#ff6a3c] hover:to-[#e03e12] text-white text-[13px] font-semibold px-4 py-2 shadow-[0_6px_16px_rgba(239,68,23,0.32)] transition-all hover:-translate-y-[1px] active:scale-[0.98] whitespace-nowrap"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile / Tablet Theme Toggle + Menu Toggle */}
        <div className="lg:hidden flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-1.5 rounded-full border border-slate-200/80 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 text-slate-600 dark:text-amber-300 hover:text-[#F4511E] transition-colors"
          >
            {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen((prev) => !prev);
            }}
            className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </nav>

      {/* Mobile Backdrop Overlay */}
      <div
        aria-hidden="true"
        onClick={() => setMobileOpen(false)}
        className={`lg:hidden fixed inset-0 z-30 bg-slate-950/30 dark:bg-slate-950/60 backdrop-blur-[2px] transition-opacity duration-200 motion-reduce:transition-none ${
          mobileOpen ? 'opacity-100 visible pointer-events-auto' : 'opacity-0 invisible pointer-events-none'
        }`}
      />

      {/* Polished Mobile Navigation Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        aria-hidden={!mobileOpen}
        className={`lg:hidden fixed inset-x-3 sm:inset-x-6 top-3 sm:top-4 z-40 mx-auto max-w-[520px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-[0_20px_48px_-12px_rgba(15,23,42,0.16),0_0_0_1px_rgba(244,81,30,0.05)] p-4 sm:p-5 flex flex-col gap-3.5 transition-all duration-200 ease-out origin-top motion-reduce:transition-none motion-reduce:transform-none ${
          mobileOpen
            ? 'opacity-100 translate-y-0 scale-100 visible pointer-events-auto'
            : 'opacity-0 -translate-y-2 scale-[0.98] invisible pointer-events-none'
        }`}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 focus:outline-none min-w-0"
            aria-label="compressor home"
          >
            <CompressorLogoMark className="w-7 h-7 shrink-0" />
            <CompressorWordmark className="h-[18px] w-auto text-[#2d313c] dark:text-white" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600 active:scale-95 transition-all"
          >
            <X className="w-4 h-4 stroke-[2]" />
          </button>
        </div>

        {/* Main Navigation Links */}
        <div className="flex flex-col gap-1">
          {[...NAV_LINKS, { label: 'QuickDrop', to: '/quickdrop', icon: Send }].map((item) => {
            const active = isRouteActive(item.to);
            const Icon = item.icon;
            return (
              <NavLink
                key={item.label}
                to={item.to}
                tabIndex={mobileOpen ? 0 : -1}
                onClick={() => setMobileOpen(false)}
                className={`min-h-[42px] flex items-center justify-between text-[13.5px] px-3 py-2 rounded-xl transition-all duration-150 active:scale-[0.99] ${
                  active
                    ? 'text-[#F4511E] font-semibold bg-orange-50/80 dark:bg-orange-950/30 ring-1 ring-[#F4511E]/15'
                    : 'font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 stroke-[1.85] shrink-0 transition-colors ${
                      active ? 'text-[#F4511E]' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {active && <span className="w-1.5 h-1.5 rounded-full bg-[#F4511E] shrink-0" />}
              </NavLink>
            );
          })}
        </div>

        {/* User Dashboard / Auth Section */}
        <div className="border-t border-slate-100 dark:border-slate-800/80 pt-3.5">
          {authLoading && !user ? (
            <div
              aria-hidden="true"
              className="w-28 h-8 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse"
            />
          ) : user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 px-3 py-2.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#ff6a2b] to-[#f4511e] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {user.name}
                    </p>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F4511E] shrink-0">
                      Account
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
                  { label: 'History', to: '/history', icon: History },
                  { label: 'Profile', to: '/profile', icon: User },
                  { label: 'Settings', to: '/settings', icon: Settings },
                ].map((item) => {
                  const active = isRouteActive(item.to);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      tabIndex={mobileOpen ? 0 : -1}
                      onClick={() => setMobileOpen(false)}
                      className={`min-h-[42px] text-[13px] px-3 py-2 rounded-xl flex items-center gap-2.5 border transition-all duration-150 active:scale-[0.98] ${
                        active
                          ? 'text-[#F4511E] font-semibold bg-orange-50/80 dark:bg-orange-950/30 border-[#F4511E]/20'
                          : 'font-medium text-slate-700 dark:text-slate-200 bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-300/80 dark:hover:border-slate-700'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 stroke-[1.85] shrink-0 ${
                          active ? 'text-[#F4511E]' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
                <button
                  type="button"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => {
                    setMobileOpen(false);
                    setAccountModal({ open: true, mode: 'switch' });
                  }}
                  className="min-h-[42px] text-[13px] font-medium text-slate-700 dark:text-slate-200 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-300/80 dark:hover:border-slate-700 px-3 py-2 rounded-xl flex items-center justify-between gap-1.5 transition-all duration-150 active:scale-[0.98]"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Users className="w-4 h-4 stroke-[1.85] text-slate-400 dark:text-slate-500 shrink-0" />
                    <span className="truncate">Switch</span>
                  </span>
                  {savedAccounts.length > 1 && (
                    <span className="rounded-full bg-orange-50 dark:bg-orange-950/50 text-[#F4511E] px-1.5 py-0.5 text-[10px] font-bold shrink-0">
                      {savedAccounts.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => {
                    setMobileOpen(false);
                    setAccountModal({ open: true, mode: 'add' });
                  }}
                  className="min-h-[42px] text-[13px] font-medium text-slate-700 dark:text-slate-200 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-300/80 dark:hover:border-slate-700 px-3 py-2 rounded-xl flex items-center gap-2.5 transition-all duration-150 active:scale-[0.98]"
                >
                  <UserPlus className="w-4 h-4 stroke-[1.85] text-[#F4511E] shrink-0" />
                  <span className="truncate">Add Account</span>
                </button>
                <button
                  type="button"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => {
                    setMobileOpen(false);
                    navigate('/', { replace: true });
                    logout();
                  }}
                  className="col-span-2 min-h-[42px] text-[13px] font-semibold text-red-600 dark:text-red-400 bg-white dark:bg-slate-900/60 hover:bg-red-50/80 dark:hover:bg-red-950/30 border border-red-200/80 dark:border-red-900/50 hover:border-red-300 dark:hover:border-red-800 px-3.5 py-2 rounded-xl flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98]"
                >
                  <LogOut className="w-4 h-4 stroke-[1.85] shrink-0" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <Link
                to="/login"
                tabIndex={mobileOpen ? 0 : -1}
                onClick={() => setMobileOpen(false)}
                className="min-h-[44px] inline-flex items-center justify-center text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-[#F4511E] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                tabIndex={mobileOpen ? 0 : -1}
                onClick={() => setMobileOpen(false)}
                className="min-h-[44px] flex-1 inline-flex items-center justify-center text-center rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] hover:from-[#ff6a3c] hover:to-[#e03e12] text-white text-sm font-semibold px-4 py-2.5 shadow-[0_3px_10px_rgba(239,68,23,0.3)] transition-all active:scale-[0.98]"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      </div>

      <AccountSwitcherModal
        isOpen={accountModal.open}
        initialMode={accountModal.mode}
        onClose={() => setAccountModal((prev) => ({ ...prev, open: false }))}
      />

      {accountNotice && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[95] flex items-center gap-2 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2.5 text-xs font-semibold shadow-xl border border-slate-700/60 dark:border-slate-200"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{accountNotice.message}</span>
        </div>
      )}
    </header>
  );
}
