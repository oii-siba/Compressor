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
  Crown,
  Receipt,
} from 'lucide-react';
import { CompressorLogoMark, CompressorWordmark } from './CompressorLogo';
import { useAuth } from '../context/AuthContext';
import { prefetchAuthRoutes } from '../utils/prefetchRoutes';

const NAV_LINKS = [
  { label: 'Compressor', to: '/compress' },
  { label: 'Converter', to: '/convert' },
  { label: 'Developers', to: '/developers' },
  { label: 'Glossary', to: '/glossary' },
  { label: 'Status', to: '/status' },
  { label: 'Pricing', to: '/pricing' },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [dotStyle, setDotStyle] = useState({ left: 0, visible: false });

  const navRef = useRef(null);
  const linkRefs = useRef({});
  const dropdownRef = useRef(null);

  const { user, isPro, logout } = useAuth();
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
    const onClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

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
    <header className="relative z-30 w-full flex justify-center pt-4 sm:pt-5 px-4 sm:px-6">
      <nav
        ref={navRef}
        aria-label="Primary navigation"
        className="relative w-full max-w-[1040px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-full border border-slate-200/80 dark:border-slate-700/80 shadow-[0_4px_24px_rgba(15,23,42,0.06)] px-3.5 sm:px-5 py-2 flex items-center justify-between gap-2"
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
          <CompressorWordmark className="h-[19px] sm:h-[21px] w-auto text-[#2d313c] dark:text-white" />
        </Link>

        {/* Center: Navigation Links */}
        <ul className="hidden lg:flex items-center gap-5 xl:gap-6">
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

        {/* Right: Auth or Dashboard + Profile Dropdown */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          {user ? (
            <>
              <NavLink
                ref={(el) => {
                  linkRefs.current['/dashboard'] = el;
                }}
                to="/dashboard"
                onMouseEnter={prefetchAuthRoutes}
                onFocus={prefetchAuthRoutes}
                className={() => getLinkClass('/dashboard')}
              >
                <span className="inline-flex items-center gap-1">
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Dashboard</span>
                </span>
              </NavLink>

              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onMouseEnter={prefetchAuthRoutes}
                  onClick={() => {
                    prefetchAuthRoutes();
                    setProfileMenuOpen((prev) => !prev);
                  }}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] hover:from-[#ff6a3c] hover:to-[#e03e12] text-white text-[13px] font-semibold px-3.5 py-1.5 shadow-[0_3px_10px_rgba(239,68,23,0.3)] transition-all"
                >
                  <User className="w-3.5 h-3.5" />
                  <span className="max-w-[90px] truncate">{user.name.split(' ')[0]}</span>
                  {isPro && (
                    <span className="bg-white/25 text-white text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full leading-none">
                      PRO
                    </span>
                  )}
                  <ChevronDown className="w-3.5 h-3.5 opacity-90" />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-50"
                  >
                    <Link
                      to="/profile"
                      role="menuitem"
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
                      onClick={() => {
                        setProfileMenuOpen(false);
                      }}
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <History className="w-4 h-4 text-slate-400" />
                      <span>History</span>
                    </Link>
                    {isPro ? (
                      <>
                        <Link
                          to="/membership"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                          }}
                          className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Crown className="w-4 h-4 text-[#F4511E]" />
                          <span>My Lifetime Membership</span>
                        </Link>
                        <Link
                          to="/membership#payments"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                          }}
                          className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Receipt className="w-4 h-4 text-slate-400" />
                          <span>Payment History</span>
                        </Link>
                      </>
                    ) : (
                      <Link
                        to="/pricing"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                        }}
                        className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-semibold text-[#F4511E] hover:bg-orange-50/70 dark:hover:bg-orange-950/30"
                      >
                        <Crown className="w-4 h-4" />
                        <span>Upgrade to Pro</span>
                      </Link>
                    )}
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate('/', { replace: true });
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Logout</span>
                    </button>
                  </div>
                )}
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
              <Link
                to="/signup"
                className="inline-flex items-center justify-center rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] hover:from-[#ff6a3c] hover:to-[#e03e12] text-white text-[13px] font-semibold px-4 py-2 shadow-[0_3px_10px_rgba(239,68,23,0.3)] transition-all active:scale-[0.98] whitespace-nowrap"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile / Tablet Menu Toggle */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen((prev) => !prev);
          }}
          className="lg:hidden p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          aria-label="Toggle menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </nav>

      {/* Compact Mobile Dropdown */}
      {mobileOpen && (
        <div className="lg:hidden absolute top-[68px] left-4 right-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl p-4 flex flex-col gap-2 z-40">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isRouteActive(item.to);
              return (
                <NavLink
                  key={item.label}
                  to={item.to}
                  onClick={() => {
                    setMobileOpen(false);
                  }}
                  className={`flex items-center justify-between text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
                    active
                      ? 'text-[#F4511E] font-semibold bg-orange-50/70 dark:bg-orange-950/30'
                      : 'text-slate-700 dark:text-slate-200 hover:text-[#F4511E] hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && <span className="w-1.5 h-1.5 rounded-full bg-[#F4511E]" />}
                </NavLink>
              );
            })}
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 flex flex-wrap items-center justify-between gap-2">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  onClick={() => {
                    setMobileOpen(false);
                  }}
                  className={`text-sm font-semibold px-3 py-2 flex items-center gap-1.5 ${
                    isRouteActive('/dashboard')
                      ? 'text-[#F4511E]'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>Dashboard</span>
                  {isRouteActive('/dashboard') && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F4511E]" />
                  )}
                </Link>
                <Link
                  to="/settings"
                  onClick={() => {
                    setMobileOpen(false);
                  }}
                  className="text-sm font-medium text-slate-700 dark:text-slate-200 px-3 py-2"
                >
                  Settings
                </Link>
                <Link
                  to="/profile"
                  onClick={() => {
                    setMobileOpen(false);
                  }}
                  className="text-sm font-medium text-slate-700 dark:text-slate-200 px-3 py-2"
                >
                  Profile
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigate('/', { replace: true });
                    logout();
                  }}
                  className="text-sm font-medium text-red-600 px-3 py-2"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => {
                    setMobileOpen(false);
                  }}
                  className="text-sm font-medium text-slate-700 dark:text-slate-200 px-3 py-2"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  onClick={() => {
                    setMobileOpen(false);
                  }}
                  className="flex-1 text-center rounded-xl bg-gradient-to-b from-[#ff5d2b] to-[#eb4417] text-white text-sm font-semibold px-4 py-2.5 shadow-sm"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
