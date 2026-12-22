const STORAGE_KEY = 'pd_scroll_positions_v1';
const UI_STATE_PREFIX = 'pd_ui_state_v1:';
const MAX_SAVED_ROUTES = 45;
const POPSTATE_WINDOW_MS = 2500;

let listenersBound = false;
let lastPopstateAt = 0;
let popstateSeq = 0;
let lastPoppedBaseKey = '';
let initialNavType = null;
let initialRouteKey = null;
let initialNavConsumed = false;
let nextQueryReplaceNoReset = false;

function readStorageMap() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStorageMap(map) {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_SAVED_ROUTES) {
      entries.sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0));
      map = Object.fromEntries(entries.slice(0, MAX_SAVED_ROUTES));
    }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / privacy mode failures cleanly.
  }
}

export function getFullRouteKey() {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

export function getBaseRouteKey() {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}`;
}

export function ensureScrollTrackingInit() {
  if (typeof window === 'undefined' || listenersBound) return;
  listenersBound = true;

  if ('scrollRestoration' in window.history) {
    try {
      window.history.scrollRestoration = 'manual';
    } catch {
      // Ignore read-only history edge cases.
    }
  }

  try {
    const navEntry = window.performance?.getEntriesByType?.('navigation')?.[0];
    initialNavType = navEntry?.type || 'navigate';
  } catch {
    initialNavType = 'navigate';
  }
  initialRouteKey = getFullRouteKey();

  window.addEventListener('popstate', () => {
    popstateSeq += 1;
    lastPopstateAt = Date.now();
    lastPoppedBaseKey = getBaseRouteKey();
  });
}

if (typeof window !== 'undefined') {
  ensureScrollTrackingInit();
}

export function getInitialNavType() {
  ensureScrollTrackingInit();
  return initialNavType;
}

export function getInitialRouteKey() {
  ensureScrollTrackingInit();
  return initialRouteKey;
}

export function getPopstateSeq() {
  return popstateSeq;
}

export function wasRecentPopstate() {
  return lastPopstateAt > 0 && Date.now() - lastPopstateAt < POPSTATE_WINDOW_MS;
}

export function clearPendingPopstate() {
  lastPopstateAt = 0;
  lastPoppedBaseKey = '';
}

export function consumeInitialNavState() {
  initialNavConsumed = true;
}

export function replaceRouteUrlWithoutScrollReset(nextUrl) {
  if (typeof window === 'undefined' || !nextUrl) return;
  const currentKey = getFullRouteKey();
  const currentSaved = readSavedScrollPosition(currentKey);
  const currentY = currentSaved != null ? currentSaved : Math.round(window.scrollY || 0);
  nextQueryReplaceNoReset = true;
  window.history.replaceState(window.history.state, '', nextUrl);
  const updatedKey = getFullRouteKey();
  saveScrollPosition(updatedKey, currentY);
}

export function takeQueryReplaceNoResetFlag() {
  const val = nextQueryReplaceNoReset;
  nextQueryReplaceNoReset = false;
  return val;
}

export function saveScrollPosition(routeKey, scrollY) {
  if (!routeKey || typeof window === 'undefined') return;
  const y = Math.max(0, Math.round(Number(scrollY) || 0));
  const map = readStorageMap();
  map[routeKey] = { y, ts: Date.now() };
  writeStorageMap(map);
}

export function readSavedScrollPosition(routeKey) {
  if (!routeKey || typeof window === 'undefined') return null;
  const map = readStorageMap();
  const entry = map[routeKey];
  if (!entry || typeof entry.y !== 'number' || Number.isNaN(entry.y)) {
    return null;
  }
  return Math.max(0, entry.y);
}

/**
 * Returns true if the current mount represents a browser reload, bfcache back/forward,
 * or SPA popstate back/forward navigation for which per-route UI state (accordions, filters)
 * should be restored so page height and view match the previous position.
 */
export function shouldRestoreRouteUiState(expectedBasePath = '') {
  if (typeof window === 'undefined') return false;
  ensureScrollTrackingInit();
  const currentBase = getBaseRouteKey();
  if (expectedBasePath && !window.location.pathname.startsWith(expectedBasePath)) {
    return false;
  }
  if (
    !initialNavConsumed &&
    (initialNavType === 'reload' || initialNavType === 'back_forward') &&
    initialRouteKey &&
    initialRouteKey.split('#')[0] === currentBase
  ) {
    return true;
  }
  return (
    wasRecentPopstate() &&
    (!lastPoppedBaseKey || lastPoppedBaseKey === currentBase)
  );
}

export function saveRouteUiState(key, value) {
  if (typeof window === 'undefined' || !key) return;
  try {
    window.sessionStorage.setItem(`${UI_STATE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors.
  }
}

export function readRouteUiState(key) {
  if (typeof window === 'undefined' || !key) return null;
  try {
    const raw = window.sessionStorage.getItem(`${UI_STATE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
