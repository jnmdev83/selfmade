'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;
import {
  clearPendingPopstate,
  consumeInitialNavState,
  ensureScrollTrackingInit,
  getBaseRouteKey,
  getFullRouteKey,
  getInitialNavType,
  getInitialRouteKey,
  getPopstateSeq,
  readSavedScrollPosition,
  saveScrollPosition,
  takeQueryReplaceNoResetFlag,
  wasRecentPopstate,
} from '../lib/scroll-state';

const SCROLL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

/**
 * Restores exact scroll position across browser Back/Forward (popstate) and Refresh (reload),
 * waiting cleanly while client-fetched pages render their full layout height.
 */
export default function ScrollRestorationManager() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeDepsKey = `${pathname}?${searchParams?.toString() || ''}`;

  const mountedRef = useRef(false);
  const prevFullKeyRef = useRef('');
  const prevBaseKeyRef = useRef('');
  const activeRouteKeyRef = useRef('');
  const restoringRef = useRef(false);
  const pendingZeroTimerRef = useRef(null);
  const cleanupRestoreRef = useRef(null);
  const latestNonZeroYRef = useRef(0);
  const handledPopSeqRef = useRef(0);
  const pendingRestoreRef = useRef(null);
  const lastHashLinkClickAtRef = useRef(0);

  useEffect(() => {
    ensureScrollTrackingInit();
    activeRouteKeyRef.current = getFullRouteKey();

    const clearPendingZero = () => {
      if (pendingZeroTimerRef.current) {
        window.clearTimeout(pendingZeroTimerRef.current);
        pendingZeroTimerRef.current = null;
      }
    };

    const handleScroll = () => {
      if (restoringRef.current || pendingRestoreRef.current) return;
      if (document.querySelector('[data-page-loading="true"]')) return;
      const key = activeRouteKeyRef.current || getFullRouteKey();
      const y = Math.round(window.scrollY || 0);

      if (y > 0) {
        clearPendingZero();
        latestNonZeroYRef.current = y;
        saveScrollPosition(key, y);
        return;
      }

      // Delay committing scrollY = 0 briefly so programmatic router.push / Next.js
      // resetting scroll to 0 during route transitions does not clobber the previous
      // route's saved scroll offset before pathname updates.
      const saved = readSavedScrollPosition(key);
      if (saved && saved > 0) {
        clearPendingZero();
        pendingZeroTimerRef.current = window.setTimeout(() => {
          pendingZeroTimerRef.current = null;
          if (
            !restoringRef.current &&
            !pendingRestoreRef.current &&
            !document.querySelector('[data-page-loading="true"]') &&
            activeRouteKeyRef.current === key &&
            Math.round(window.scrollY || 0) === 0
          ) {
            latestNonZeroYRef.current = 0;
            saveScrollPosition(key, 0);
          }
        }, 180);
      } else {
        saveScrollPosition(key, 0);
      }
    };

    const flushCurrentScroll = () => {
      clearPendingZero();
      if (restoringRef.current || pendingRestoreRef.current) return;
      if (document.querySelector('[data-page-loading="true"]')) return;
      const key = activeRouteKeyRef.current || getFullRouteKey();
      const y = Math.round(window.scrollY || 0);
      saveScrollPosition(key, y);
    };

    const handleClickCapture = (event) => {
      const interactive = event.target?.closest?.('a[href], button');
      if (!interactive) return;
      const anchor = event.target?.closest?.('a[href]');
      if (anchor) {
        const rawHref = anchor.getAttribute('href') || '';
        const isSamePageHash =
          rawHref.startsWith('#') ||
          (rawHref.includes('#') &&
            anchor.pathname === window.location.pathname &&
            anchor.search === window.location.search);
        if (isSamePageHash) {
          lastHashLinkClickAtRef.current = Date.now();
        }
      }
      const stillLoading = Boolean(document.querySelector('[data-page-loading="true"]'));
      if (stillLoading && restoringRef.current) return;
      pendingRestoreRef.current = null;
      if (cleanupRestoreRef.current) {
        cleanupRestoreRef.current();
        cleanupRestoreRef.current = null;
      }
      const key = activeRouteKeyRef.current || getFullRouteKey();
      const y = Math.round(window.scrollY || 0);
      saveScrollPosition(key, y);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushCurrentScroll();
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('pagehide', flushCurrentScroll);
    window.addEventListener('beforeunload', flushCurrentScroll);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('click', handleClickCapture, true);

    return () => {
      clearPendingZero();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pagehide', flushCurrentScroll);
      window.removeEventListener('beforeunload', flushCurrentScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('click', handleClickCapture, true);
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    const clearPrePaintGuard = () => {
      try {
        document.documentElement.removeAttribute('data-restoring-scroll');
      } catch {
        // Ignore DOM teardown edge cases.
      }
    };

    const cancelActiveRestore = (clearPending = true) => {
      if (clearPending) {
        pendingRestoreRef.current = null;
      }
      if (cleanupRestoreRef.current) {
        cleanupRestoreRef.current(clearPending);
        cleanupRestoreRef.current = null;
      }
    };

    const runRestore = (targetY, targetHash = '', routeKey = getFullRouteKey()) => {
      cancelActiveRestore(false);

      if ((targetY == null || targetY <= 0) && !targetHash) {
        pendingRestoreRef.current = null;
        restoringRef.current = false;
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        clearPrePaintGuard();
        return;
      }

      pendingRestoreRef.current = { routeKey, targetY, targetHash };
      restoringRef.current = true;
      let cancelled = false;
      let settledTimer = null;
      let hardTimeoutTimer = null;
      let rafId = null;
      let stableMaxSince = -1;

      const finish = (clearPending = true) => {
        if (cancelled) return;
        cancelled = true;
        restoringRef.current = false;
        if (clearPending) {
          pendingRestoreRef.current = null;
        }
        clearPrePaintGuard();
        if (settledTimer) window.clearTimeout(settledTimer);
        if (hardTimeoutTimer) window.clearTimeout(hardTimeoutTimer);
        if (rafId) window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        mutationObserver.disconnect();
        window.removeEventListener('wheel', handleUserAbort);
        window.removeEventListener('touchmove', handleUserAbort);
        window.removeEventListener('keydown', handleUserKeyAbort);
      };

      const handleUserAbort = () => {
        finish();
      };

      const handleUserKeyAbort = (e) => {
        if (SCROLL_KEYS.has(e.key)) {
          finish();
        }
      };

      const attemptScroll = () => {
        if (cancelled) return;
        const stillLoading = Boolean(document.querySelector('[data-page-loading="true"]'));
        if (stillLoading) return;

        let desiredY = targetY;
        if ((desiredY == null || desiredY <= 0) && targetHash) {
          const id = targetHash.replace(/^#/, '');
          const hashEl = id ? document.getElementById(id) : null;
          if (!hashEl) return;
          desiredY = Math.max(0, Math.round(hashEl.getBoundingClientRect().top + window.scrollY - 84));
        }

        if (desiredY == null) {
          finish();
          return;
        }

        const maxScrollable = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const clampedY = Math.min(desiredY, maxScrollable);

        if (Math.abs(window.scrollY - clampedY) > 1) {
          window.scrollTo({ top: clampedY, left: 0, behavior: 'instant' });
        }

        const reachedTarget = maxScrollable >= desiredY - 2;
        if (reachedTarget) {
          clearPrePaintGuard();
        }
        if (maxScrollable !== stableMaxSince) {
          stableMaxSince = maxScrollable;
          if (settledTimer) {
            window.clearTimeout(settledTimer);
            settledTimer = null;
          }
        }

        if (!settledTimer) {
          const delay = reachedTarget ? 450 : 700;
          settledTimer = window.setTimeout(() => {
            if (!cancelled) {
              const finalMax = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
              const finalY = Math.min(desiredY, finalMax);
              if (Math.abs(window.scrollY - finalY) > 1) {
                window.scrollTo({ top: finalY, left: 0, behavior: 'instant' });
              }
              finish();
            }
          }, delay);
        }
      };

      const scheduleAttempt = () => {
        if (cancelled) return;
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(attemptScroll);
      };

      const resizeObserver = new ResizeObserver(scheduleAttempt);
      resizeObserver.observe(document.documentElement);

      const mutationObserver = new MutationObserver(scheduleAttempt);
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-page-loading'],
      });

      window.addEventListener('wheel', handleUserAbort, { passive: true });
      window.addEventListener('touchmove', handleUserAbort, { passive: true });
      window.addEventListener('keydown', handleUserKeyAbort);

      hardTimeoutTimer = window.setTimeout(() => {
        if (!cancelled) {
          attemptScroll();
          finish();
        }
      }, 4000);

      scheduleAttempt();
      cleanupRestoreRef.current = finish;
    };

    const handleRouteSync = (fromHashOrPop = false) => {
      if (pendingZeroTimerRef.current) {
        window.clearTimeout(pendingZeroTimerRef.current);
        pendingZeroTimerRef.current = null;
      }

      const fullKey = getFullRouteKey();
      const baseKey = getBaseRouteKey();
      const currentHash = window.location.hash || '';

      if (!mountedRef.current) {
        mountedRef.current = true;
        activeRouteKeyRef.current = fullKey;
        prevFullKeyRef.current = fullKey;
        prevBaseKeyRef.current = baseKey;

        const navType = getInitialNavType();
        if (
          (navType === 'reload' || navType === 'back_forward') &&
          getInitialRouteKey() === fullKey
        ) {
          const savedY = readSavedScrollPosition(fullKey);
          if (savedY != null && savedY > 0) {
            runRestore(savedY, currentHash, fullKey);
            return;
          }
          if (currentHash) {
            runRestore(null, currentHash, fullKey);
            return;
          }
        }
        if (currentHash) {
          runRestore(null, currentHash, fullKey);
        } else {
          clearPrePaintGuard();
        }
        return;
      }

      const prevFullKey = prevFullKeyRef.current;
      const prevBaseKey = prevBaseKeyRef.current;
      if (prevFullKey === fullKey && !fromHashOrPop) {
        const pending = pendingRestoreRef.current;
        if (pending && pending.routeKey === fullKey) {
          runRestore(pending.targetY, pending.targetHash, fullKey);
        }
        return;
      }

      const isReplaceNoReset = takeQueryReplaceNoResetFlag();
      const currentPopSeq = getPopstateSeq();
      const isFreshHashClick =
        Boolean(currentHash) && Date.now() - lastHashLinkClickAtRef.current < 1000;
      const isPop =
        !isFreshHashClick &&
        currentPopSeq !== handledPopSeqRef.current &&
        wasRecentPopstate();
      if (isPop) {
        handledPopSeqRef.current = currentPopSeq;
      } else if (!isReplaceNoReset) {
        clearPendingPopstate();
      }

      consumeInitialNavState();
      activeRouteKeyRef.current = fullKey;
      prevFullKeyRef.current = fullKey;
      prevBaseKeyRef.current = baseKey;

      if (isReplaceNoReset) {
        return;
      }

      if (isPop) {
        const savedY = readSavedScrollPosition(fullKey);
        if (savedY != null) {
          runRestore(savedY, currentHash, fullKey);
        } else if (currentHash) {
          runRestore(null, currentHash, fullKey);
        }
        return;
      }

      // Same-page hash click (e.g. clicking #reviews on the same programme page):
      // let native browser hash jump handle it cleanly once loaded.
      if (prevBaseKey === baseKey && currentHash) {
        cancelActiveRestore();
        return;
      }

      // Forward push navigation (<Link>, router.push)
      if (currentHash) {
        runRestore(null, currentHash, fullKey);
      } else {
        cancelActiveRestore();
        restoringRef.current = false;
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    };

    handleRouteSync(false);

    const onHashOrPop = () => handleRouteSync(true);
    window.addEventListener('hashchange', onHashOrPop);
    return () => {
      window.removeEventListener('hashchange', onHashOrPop);
      cancelActiveRestore(false);
    };
  }, [routeDepsKey]);

  return null;
}
