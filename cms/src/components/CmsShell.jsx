'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowSquareOut,
  BookOpen,
  Broadcast,
  CalendarCheck,
  ChartBar,
  ClipboardText,
  CurrencyInr,
  Globe,
  Handshake,
  IdentificationCard,
  List,
  ShieldCheck,
  SlidersHorizontal,
  UserSwitch,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../lib/auth-context';
import { prefetchCmsRouteData } from '../lib/route-prefetch';
import ImpersonationBanner from './ImpersonationBanner';
import ImpersonatePickerModal from './ImpersonatePickerModal';
import SidebarProfileSwitcher from './SidebarProfileSwitcher';
import {
  CmsRoleStripSkeleton,
  CmsSidebarSkeleton,
  CmsTopbarAuthSkeleton,
  PageContentSkeleton,
} from './Skeleton';
import cms from '../styles/cms.module.css';
import styles from './CmsShell.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';
const IS_PROD = process.env.NODE_ENV === 'production';

// Track which signed-in user already had sidebar API payloads warmed
// so switching tabs never re-runs the full warmup burst.
let warmedUserKey = null;

function getPendingSkeletonVariant(href) {
  if (!href) return 'table';
  if (href === '/') return 'dashboard';
  if (href.startsWith('/batches')) return 'batches';
  if (href.startsWith('/students')) return 'students';
  if (href.startsWith('/courses/')) return 'builder';
  if (href.startsWith('/courses')) return 'courses';
  if (href.startsWith('/webinars')) return 'table';
  if (href.startsWith('/grading')) return 'tabs';
  if (href.startsWith('/mentorship')) return 'mentorship';
  if (href.startsWith('/revenue')) return 'revenue';
  if (href.startsWith('/mentor-profile')) return 'form';
  if (href.startsWith('/quality')) return 'tabs';
  if (href.startsWith('/seo')) return 'form';
  if (href.startsWith('/admin')) return 'tabs';
  return 'table';
}

/**
 * Role-aware Studio navigation shell with flush-left sidebar & top bar (port 3001).
 * Mounted once inside RootLayout so menu switches never tear down or remount the shell.
 */
export default function CmsShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout, impersonation, isRealAdmin, startImpersonating, stopImpersonating } =
    useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [impModalOpen, setImpModalOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState(null);
  const [showPendingSkeleton, setShowPendingSkeleton] = useState(false);
  const rightColRef = useRef(null);
  const pathnameRef = useRef(pathname);
  const skeletonTimerRef = useRef(null);
  const clearTimerRef = useRef(null);

  const clearPendingNav = () => {
    if (skeletonTimerRef.current) {
      clearTimeout(skeletonTimerRef.current);
      skeletonTimerRef.current = null;
    }
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    setPendingHref(null);
    setShowPendingSkeleton(false);
  };

  useEffect(() => {
    pathnameRef.current = pathname;
    clearPendingNav();
    if (rightColRef.current) {
      rightColRef.current.scrollTop = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const handleSignOut = async () => {
    setMobileOpen(false);
    setImpModalOpen(false);
    await logout();
    router.replace('/');
  };

  useEffect(() => () => clearPendingNav(), []);

  // Only show workspace chrome skeleton while restoring auth on sub-routes,
  // never flashing the dark sidebar skeleton over the centered sign-in page on `/`.
  const showWorkspaceShell = Boolean(user) || (loading && pathname !== '/');

  const roles = user?.roles || [];
  const isAuthor = roles.includes('EDUCATOR') || roles.includes('ADMIN');
  const isQuality = roles.includes('QUALITY_MANAGER') || roles.includes('ADMIN');
  const isAdmin = roles.includes('ADMIN');
  const displayName = user?.profile?.fullName || user?.fullName || user?.email || '';

  const navSections = useMemo(
    () =>
      user
        ? [
            {
              heading: 'Studio',
              items: [{ href: '/', label: 'Analytics Overview', icon: ChartBar, exact: true }],
            },
            ...(isAuthor
              ? [
                  {
                    heading: 'Teaching & Cohorts',
                    items: [
                      { href: '/courses', label: 'Courses & Lessons', icon: BookOpen },
                      { href: '/batches', label: 'Batches & Live', icon: CalendarCheck },
                      { href: '/webinars', label: 'Webinars', icon: Broadcast },
                      { href: '/students', label: 'Students & Progress', icon: UsersThree },
                      { href: '/grading', label: 'Grading & Feedback', icon: ClipboardText },
                      { href: '/mentorship', label: 'Mentorship Calendar', icon: Handshake },
                      { href: '/revenue', label: 'Revenue & Payouts', icon: CurrencyInr },
                    ],
                  },
                ]
              : []),
            {
              heading: 'Identity',
              items: [
                { href: '/mentor-profile', label: 'Mentor Profile & KYC', icon: IdentificationCard },
              ],
            },
            ...(isQuality || isAdmin
              ? [
                  {
                    heading: 'Governance',
                    items: [
                      ...(isQuality
                        ? [{ href: '/quality', label: 'Quality Queue', icon: ShieldCheck }]
                        : []),
                      ...(isAdmin
                        ? [
                            { href: '/admin', label: 'Platform Admin', icon: SlidersHorizontal },
                            { href: '/seo', label: 'SEO & Sitemap', icon: Globe },
                          ]
                        : []),
                    ],
                  },
                ]
              : []),
          ]
        : [],
    [user, isAuthor, isQuality, isAdmin]
  );

  // One-time per-session idle API pre-warming for ALL visible sidebar items.
  // In dev mode, skip bulk `router.prefetch()` so we never jam Next.js's single-threaded
  // webpack compiler behind 10 competing route compiles.
  useEffect(() => {
    if (!user || navSections.length === 0) {
      if (!user) warmedUserKey = null;
      return undefined;
    }
    const userKey = `${user.id || user.email}:${(user.roles || []).join(',')}`;
    if (warmedUserKey === userKey) return undefined;
    warmedUserKey = userKey;

    const hrefs = navSections.flatMap((sec) => sec.items.map((item) => item.href));
    const currentPath = pathnameRef.current;
    const otherHrefs = hrefs.filter((href) => href !== currentPath);
    const timers = [];

    if (IS_PROD) {
      timers.push(
        setTimeout(() => {
          otherHrefs.forEach((href) => {
            router.prefetch(href);
          });
        }, 60)
      );
    }

    otherHrefs.forEach((href, idx) => {
      timers.push(
        setTimeout(() => {
          prefetchCmsRouteData(href);
        }, 120 + idx * 110)
      );
    });

    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, [user, navSections, router]);

  function handleNavIntent(href) {
    if (href !== pathname) {
      if (IS_PROD) {
        router.prefetch(href);
      }
      prefetchCmsRouteData(href);
    }
  }

  function handleNavClick(href) {
    setMobileOpen(false);
    // Clicking the currently loaded route must always clear any stale pending state.
    if (href === pathname) {
      clearPendingNav();
      return;
    }
    clearPendingNav();
    setPendingHref(href);
    prefetchCmsRouteData(href);
    // Delay skeleton slightly so instant/cached route switches never flash.
    skeletonTimerRef.current = setTimeout(() => {
      setShowPendingSkeleton(true);
    }, 90);
    // Safety timeout so navigation state can never remain stuck if a request stalls.
    clearTimerRef.current = setTimeout(() => {
      clearPendingNav();
    }, 10000);
  }

  function isItemActive(item) {
    if (item.exact || item.href === '/') return pathname === '/';
    return pathname?.startsWith(item.href);
  }

  function isItemPending(item) {
    if (!pendingHref || isItemActive(item)) return false;
    if (item.exact || item.href === '/') return pendingHref === '/';
    return pendingHref.startsWith(item.href);
  }

  async function handleStartImpersonate(targetUserId, targetHint = null) {
    const result = await startImpersonating(targetUserId, {
      returnPath: pathname || '/',
    });
    const nextRoles = result?.user?.roles || targetHint?.roles || [];
    const curPath = pathname || '/';
    const needsHome =
      (curPath.startsWith('/admin') && !nextRoles.includes('ADMIN')) ||
      (curPath.startsWith('/quality') &&
        !nextRoles.includes('QUALITY_MANAGER') &&
        !nextRoles.includes('ADMIN')) ||
      ((curPath.startsWith('/courses') ||
        curPath.startsWith('/batches') ||
        curPath.startsWith('/webinars') ||
        curPath.startsWith('/students') ||
        curPath.startsWith('/grading') ||
        curPath.startsWith('/mentorship') ||
        curPath.startsWith('/revenue')) &&
        !nextRoles.includes('EDUCATOR') &&
        !nextRoles.includes('ADMIN'));
    if (needsHome) {
      router.push('/');
    } else if (result?.returnPath && result.returnPath !== curPath && !impersonation?.active) {
      router.push(result.returnPath);
    }
  }

  async function handleExitImpersonate() {
    const result = await stopImpersonating();
    if (result?.returnPath && result.returnPath !== pathname) {
      router.push(result.returnPath);
    }
  }

  return (
    <div className={styles.shellRoot}>
      <ImpersonationBanner
        onSwitchProfile={(nextId, cand) => handleStartImpersonate(nextId, cand)}
        onExit={handleExitImpersonate}
      />

      <header className={styles.header}>
        <div className={styles.inner}>
          <div className={styles.left}>
            {user ? (
              <button
                type="button"
                className={styles.mobileToggle}
                aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((p) => !p)}
              >
                {mobileOpen ? <X size={20} /> : <List size={20} />}
              </button>
            ) : null}

            <div className={showWorkspaceShell ? styles.brandSlotAligned : styles.brandSlot}>
              <Link href="/" className={styles.brand}>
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
                <span>Practice Desk</span>
                <span className={styles.brandTag}>STUDIO</span>
              </Link>
            </div>

            {loading && pathname !== '/' ? (
              <CmsRoleStripSkeleton />
            ) : user && roles.length > 0 ? (
              <div className={styles.roleStrip} aria-label="Active roles">
                {roles
                  .filter((r) => r !== 'STUDENT' || roles.length === 1)
                  .map((role) => (
                    <span key={role} className={styles.roleTag}>
                      {role.replace('_', ' ')}
                    </span>
                  ))}
              </div>
            ) : null}
          </div>

          <div className={styles.right}>
            {user && isRealAdmin ? (
              <button
                type="button"
                onClick={() => setImpModalOpen(true)}
                className={styles.impersonateBtn}
                title="View Studio as another user"
              >
                <UserSwitch size={15} aria-hidden="true" />
                <span>{impersonation?.active ? 'Switch Profile' : 'View as'}</span>
              </button>
            ) : null}

            <a
              href={PUBLIC_WEB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.publicLink}
            >
              <span>Public Desk</span>
              <ArrowSquareOut size={14} aria-hidden="true" />
            </a>

            {loading && pathname !== '/' ? (
              <CmsTopbarAuthSkeleton />
            ) : user ? (
              <div className={styles.accountActions}>
                <span className={styles.userChip} title={user.email}>
                  {displayName}
                </span>
                <button type="button" onClick={handleSignOut} className={styles.signOutBtn}>
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {user && mobileOpen ? (
          <nav className={styles.mobileDrawer} aria-label="Mobile studio navigation">
            {navSections.map((sec) => (
              <div key={sec.heading} className={styles.drawerGroup}>
                <span className={styles.drawerHeading}>{sec.heading}</span>
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item);
                  const pending = isItemPending(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={IS_PROD}
                      className={`${styles.sideLink} ${active ? styles.sideLinkActive : ''} ${pending ? styles.sideLinkPending : ''}`}
                      onMouseEnter={() => handleNavIntent(item.href)}
                      onFocus={() => handleNavIntent(item.href)}
                      onClick={() => handleNavClick(item.href)}
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span>{item.label}</span>
                      {pending && <span className={styles.navPendingDot} aria-hidden="true" />}
                    </Link>
                  );
                })}
              </div>
            ))}
            {isRealAdmin ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setImpModalOpen(true);
                }}
                className={styles.sideLink}
                style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left', cursor: 'pointer' }}
              >
                <UserSwitch size={17} aria-hidden="true" />
                <span>{impersonation?.active ? 'Switch Impersonated Profile' : 'View as Another User'}</span>
              </button>
            ) : null}

            <a
              href={PUBLIC_WEB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.sideLink}
            >
              <ArrowSquareOut size={17} aria-hidden="true" />
              <span>Public Desk</span>
            </a>
          </nav>
        ) : null}
      </header>

      <div className={showWorkspaceShell ? styles.workspaceLayout : styles.authLayout}>
        {showWorkspaceShell ? (
          <aside className={styles.sidebar} aria-label="Studio sidebar navigation">
            {loading && !user ? (
              <CmsSidebarSkeleton />
            ) : (
              <>
                <nav className={styles.sideNav}>
                  {navSections.map((sec) => (
                    <div key={sec.heading} className={styles.sideGroup}>
                      <span className={styles.sideGroupTitle}>{sec.heading}</span>
                      <div className={styles.sideLinkList}>
                        {sec.items.map((item) => {
                          const Icon = item.icon;
                          const active = isItemActive(item);
                          const pending = isItemPending(item);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              prefetch={IS_PROD}
                              onMouseEnter={() => handleNavIntent(item.href)}
                              onFocus={() => handleNavIntent(item.href)}
                              onClick={() => handleNavClick(item.href)}
                              className={`${styles.sideLink} ${active ? styles.sideLinkActive : ''} ${pending ? styles.sideLinkPending : ''}`}
                            >
                              <Icon size={18} aria-hidden="true" />
                              <span>{item.label}</span>
                              {pending && <span className={styles.navPendingDot} aria-hidden="true" />}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </nav>

                {isRealAdmin ? (
                  <SidebarProfileSwitcher
                    onSwitchProfile={(nextId, cand) => handleStartImpersonate(nextId, cand)}
                    onExit={handleExitImpersonate}
                  />
                ) : null}
              </>
            )}
          </aside>
        ) : null}

        <div ref={rightColRef} className={styles.rightCol}>
          {pendingHref && (
            <div className={styles.navProgress} role="progressbar" aria-label="Loading page">
              <div className={styles.navProgressBar} />
            </div>
          )}
          <main className={showWorkspaceShell ? styles.workspaceMain : styles.authMain}>
            {showPendingSkeleton && pendingHref ? (
              <div className={cms.container}>
                <PageContentSkeleton variant={getPendingSkeletonVariant(pendingHref)} />
              </div>
            ) : (
              <div key={user?.id || 'anon'}>{children}</div>
            )}
          </main>

          <footer className={styles.footer}>
            <div className={styles.footerInner}>
              <span>Practice Desk Studio · Educator, Quality &amp; Admin Workspace</span>
            </div>
          </footer>
        </div>
      </div>

      {showWorkspaceShell ? (
        <nav className={styles.mobileBottomNav} aria-label="Studio mobile bottom navigation">
          <div className={styles.bottomNavInner}>
            {[
              { href: '/', label: 'Desk', icon: ChartBar, exact: true },
              { href: '/courses', label: 'Courses', icon: BookOpen },
              { href: '/batches', label: 'Batches', icon: CalendarCheck },
              { href: '/grading', label: 'Grading', icon: ClipboardText },
            ].map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={IS_PROD}
                  onMouseEnter={() => handleNavIntent(item.href)}
                  onClick={() => handleNavClick(item.href)}
                  className={`${styles.bottomNavItem} ${active ? styles.bottomNavActive : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className={styles.bottomNavIcon} aria-hidden="true">
                    <Icon size={19} weight={active ? 'fill' : 'regular'} />
                  </span>
                  <span>{item.label}</span>
                  {active && <span className={styles.bottomNavDot} aria-hidden="true" />}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileOpen((p) => !p);
                if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`${styles.bottomNavItem} ${mobileOpen ? styles.bottomNavActive : ''}`}
              aria-expanded={mobileOpen}
              aria-label="Open all Studio sections"
            >
              <span className={styles.bottomNavIcon} aria-hidden="true">
                {mobileOpen ? <X size={19} /> : <List size={19} />}
              </span>
              <span>More</span>
            </button>
          </div>
        </nav>
      ) : null}

      <ImpersonatePickerModal
        open={impModalOpen}
        onOpenChange={setImpModalOpen}
        onPickUser={(cand) =>
          impersonation?.actor?.id && cand.id === impersonation.actor.id
            ? handleExitImpersonate()
            : handleStartImpersonate(cand.id, cand)
        }
      />
    </div>
  );
}
