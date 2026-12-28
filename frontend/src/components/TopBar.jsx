'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  BookOpen,
  CaretDown,
  ChartLineUp,
  List,
  Notebook,
  ShoppingCart,
  SignOut,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../lib/auth-context';
import { useCart } from '../lib/cart-context';
import { useSiteConfig } from '../lib/site-config-context';
import { TopBarAuthSkeleton } from './Skeleton';
import styles from './TopBar.module.css';

function BrandMark() {
  return (
    <span className={styles.mark} aria-hidden="true">
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 17l5-6 4 4 8-9" />
        <path d="M15 6h6v6" />
      </svg>
    </span>
  );
}

/**
 * Sticky dark navigation bar strictly hydrated from CMS `site:global` (no hardcoded fallbacks).
 */
export default function TopBar({
  initialQuery = '',
  searchValue = undefined,
  onSearchChange = null,
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, authHint, loading, logout } = useAuth();
  const { items } = useCart();
  const { siteConfig, siteConfigError } = useSiteConfig();
  const [localQuery, setLocalQuery] = useState(initialQuery);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);

  const headerUser = user || (loading ? authHint : null);
  const headerFirstName = user?.fullName
    ? user.fullName.trim().split(/\s+/)[0]
    : authHint?.firstName || '';

  const isHome = pathname === '/';
  const isControlled = typeof searchValue === 'string' && typeof onSearchChange === 'function';
  const currentQuery = isControlled ? searchValue : localQuery;

  useEffect(() => {
    setMobileOpen(false);
    setAccountMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    const handlePointerDown = (e) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!isControlled) {
      setLocalQuery(initialQuery);
    }
  }, [initialQuery, isControlled]);

  if (!siteConfig) {
    return (
      <header className={styles.top}>
        <div className={styles.nav} role="alert" style={{ color: '#f87171', fontSize: '0.86rem' }}>
          {siteConfigError || 'Site header configuration is unavailable.'}
        </div>
      </header>
    );
  }

  const { brandName, header } = siteConfig;

  const handleQueryInput = (value) => {
    if (isControlled) {
      onSearchChange(value);
    } else {
      setLocalQuery(value);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (isControlled) {
      const target = document.getElementById('programmes');
      if (target) target.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const trimmed = currentQuery.trim();
    router.push(trimmed ? `/programmes?q=${encodeURIComponent(trimmed)}` : '/programmes');
  };

  const scrollToHomeSection = (e, sectionId) => {
    setMobileOpen(false);
    if (!sectionId) return;
    if (e) e.preventDefault();
    if (!isHome) {
      try {
        window.sessionStorage.setItem('pd_pending_section', sectionId);
      } catch {
        // Ignore storage restrictions cleanly.
      }
      router.push('/');
      return;
    }
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const visibleNavLinks = (header.navLinks || []).filter((lnk) => !lnk.requiresAuth || headerUser);
  const drawerLinks = [
    ...(header.drawerExtraLinks || []),
    ...visibleNavLinks,
  ];

  return (
    <header className={styles.top}>
      <div className={styles.nav}>
        <button
          type="button"
          className={styles.mobileMenuBtn}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X size={21} /> : <List size={21} />}
        </button>

        <Link href="/" className={styles.brand} aria-label={brandName}>
          <BrandMark />
          <span>{brandName}</span>
        </Link>

        <nav aria-label="Primary navigation" className={styles.navLinks}>
          {visibleNavLinks.map((lnk) => {
            if (lnk.sectionId) {
              return (
                <button
                  key={`${lnk.label}-${lnk.sectionId}`}
                  type="button"
                  onClick={(e) => scrollToHomeSection(e, lnk.sectionId)}
                  className={styles.navLink}
                >
                  {lnk.label}
                </button>
              );
            }
            const active =
              lnk.matchPrefix &&
              (pathname?.startsWith(lnk.matchPrefix) ||
                (lnk.matchPrefix === '/events' && pathname?.startsWith('/webinars/')) ||
                (lnk.matchPrefix === '/my-learning' &&
                  (pathname?.startsWith('/learn/') ||
                    pathname?.startsWith('/journal') ||
                    pathname?.startsWith('/practice') ||
                    pathname?.startsWith('/performance'))));
            return (
              <Link
                key={`${lnk.label}-${lnk.href}`}
                href={lnk.href}
                className={`${styles.navLink} ${active ? styles.navLinkActive : ''}`}
              >
                {lnk.label}
              </Link>
            );
          })}
        </nav>

        <form role="search" onSubmit={handleSearch} className={styles.search}>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input
            type="search"
            name="q"
            value={currentQuery}
            onChange={(e) => handleQueryInput(e.target.value)}
            placeholder={header.searchPlaceholder}
            aria-label={header.searchPlaceholder}
            autoComplete="off"
          />
        </form>

        <div className={styles.rightGroup}>
          {headerUser && (
            <Link
              href="/notifications"
              className={`${styles.iconBtn} ${
                pathname === '/notifications' ? styles.iconBtnActive : ''
              }`}
              aria-label="Notifications"
            >
              <Bell size={19} />
            </Link>
          )}

          <Link
            href="/cart"
            className={`${styles.iconBtn} ${pathname === '/cart' ? styles.iconBtnActive : ''}`}
            aria-label={`Cart (${items.length})`}
          >
            <ShoppingCart size={19} />
            {items.length > 0 && <span className={styles.cartBadge}>{items.length}</span>}
          </Link>

          {headerUser ? (
            <div className={styles.accountMenuWrap} ref={accountMenuRef}>
              <button
                type="button"
                className={`${styles.accountTrigger} ${
                  accountMenuOpen || pathname === '/account' ? styles.accountTriggerActive : ''
                }`}
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
              >
                <UserCircle size={20} weight="regular" aria-hidden="true" />
                <span className={styles.accountTriggerLabel}>
                  {headerFirstName || 'Account'}
                </span>
                <CaretDown
                  size={13}
                  weight="bold"
                  aria-hidden="true"
                  className={`${styles.accountChevron} ${
                    accountMenuOpen ? styles.accountChevronOpen : ''
                  }`}
                />
              </button>

              {accountMenuOpen && (
                <div className={styles.accountDropdown} role="menu" aria-label="Your Account">
                  <div className={styles.accountDropdownHead}>
                    <span className={styles.accountDropdownTitle}>Your Account</span>
                    {user?.email && (
                      <span className={styles.accountDropdownEmail}>{user.email}</span>
                    )}
                  </div>

                  <div className={styles.accountDropdownList}>
                    <Link
                      href="/account"
                      role="menuitem"
                      className={`${styles.accountMenuItem} ${
                        pathname === '/account' ? styles.accountMenuItemActive : ''
                      }`}
                      onClick={() => setAccountMenuOpen(false)}
                    >
                      <UserCircle size={18} aria-hidden="true" />
                      <span>My Profile</span>
                    </Link>

                    <Link
                      href="/my-learning"
                      role="menuitem"
                      className={`${styles.accountMenuItem} ${
                        pathname?.startsWith('/my-learning') ? styles.accountMenuItemActive : ''
                      }`}
                      onClick={() => setAccountMenuOpen(false)}
                    >
                      <BookOpen size={18} aria-hidden="true" />
                      <span>My Courses</span>
                    </Link>

                    <Link
                      href="/journal"
                      role="menuitem"
                      className={`${styles.accountMenuItem} ${
                        pathname?.startsWith('/journal') ? styles.accountMenuItemActive : ''
                      }`}
                      onClick={() => setAccountMenuOpen(false)}
                    >
                      <Notebook size={18} aria-hidden="true" />
                      <span>Trade Journal</span>
                    </Link>

                    <Link
                      href="/practice"
                      role="menuitem"
                      className={`${styles.accountMenuItem} ${
                        pathname?.startsWith('/practice') ? styles.accountMenuItemActive : ''
                      }`}
                      onClick={() => setAccountMenuOpen(false)}
                    >
                      <ChartLineUp size={18} aria-hidden="true" />
                      <span>Practice Lab</span>
                    </Link>

                    <Link
                      href="/notifications"
                      role="menuitem"
                      className={`${styles.accountMenuItem} ${
                        pathname === '/notifications' ? styles.accountMenuItemActive : ''
                      }`}
                      onClick={() => setAccountMenuOpen(false)}
                    >
                      <Bell size={18} aria-hidden="true" />
                      <span>Notifications</span>
                    </Link>
                  </div>

                  <div className={styles.accountDropdownDivider} />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      logout();
                    }}
                    className={`${styles.accountMenuItem} ${styles.accountSignOutItem}`}
                  >
                    <SignOut size={18} aria-hidden="true" />
                    <span>{header.signOutLabel}</span>
                  </button>
                </div>
              )}
            </div>
          ) : loading ? (
            <div className={styles.authCluster}>
              <TopBarAuthSkeleton />
            </div>
          ) : (
            <div className={styles.authCluster}>
              <Link href="/login" className={`${styles.btn} ${styles.btnGhost}`}>
                {header.loginLabel}
              </Link>
              {header.startCtaHref.startsWith('#') || header.startCtaHref.startsWith('/#') ? (
                <button
                  type="button"
                  onClick={(e) => scrollToHomeSection(e, header.startCtaHref.replace(/^\/?#/, ''))}
                  className={`${styles.btn} ${styles.btnPurple}`}
                >
                  {header.startCtaLabel}
                </button>
              ) : (
                <Link href={header.startCtaHref} className={`${styles.btn} ${styles.btnPurple}`}>
                  {header.startCtaLabel}
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {mobileOpen && (
        <div className={styles.mobileDrawer}>
          <form role="search" onSubmit={handleSearch} className={styles.mobileSearch}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
            <input
              id="mobile-drawer-search"
              name="q"
              type="search"
              value={currentQuery}
              onChange={(e) => handleQueryInput(e.target.value)}
              placeholder={header.searchPlaceholder}
              aria-label={header.searchPlaceholder}
            />
          </form>

          {drawerLinks.map((lnk) => {
            if (lnk.sectionId) {
              return (
                <button
                  key={`dr-${lnk.label}-${lnk.sectionId}`}
                  type="button"
                  className={styles.mobileDrawerLinkBtn}
                  onClick={(e) => scrollToHomeSection(e, lnk.sectionId)}
                >
                  {lnk.label}
                </button>
              );
            }
            return (
              <Link
                key={`dr-${lnk.label}-${lnk.href}`}
                href={lnk.href}
                onClick={() => setMobileOpen(false)}
              >
                {lnk.label}
              </Link>
            );
          })}
          {headerUser && (
            <Link href="/notifications" onClick={() => setMobileOpen(false)}>
              Notifications
            </Link>
          )}
          <Link href="/cart" onClick={() => setMobileOpen(false)}>
            {`Cart (${items.length})`}
          </Link>
          {headerUser ? (
            <>
              <Link href="/account" onClick={() => setMobileOpen(false)}>
                My Profile ({headerFirstName || user?.email})
              </Link>
              <Link href="/my-learning" onClick={() => setMobileOpen(false)}>
                My Courses
              </Link>
              <Link href="/journal" onClick={() => setMobileOpen(false)}>
                Trade Journal
              </Link>
              <Link href="/practice" onClick={() => setMobileOpen(false)}>
                Practice Lab
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  logout();
                }}
                className={`${styles.btn} ${styles.btnPurple}`}
                style={{ width: '100%' }}
              >
                {header.signOutLabel}
              </button>
            </>
          ) : (
            <>
              <Link href="/login" onClick={() => setMobileOpen(false)}>
                {header.loginLabel}
              </Link>
              <Link
                href="/register"
                className={`${styles.btn} ${styles.btnPurple}`}
                onClick={() => setMobileOpen(false)}
                style={{ width: '100%' }}
              >
                {header.signupLabel}
              </Link>
            </>
          )}
        </div>
      )}
    </header>
  );
}
