import { createClient as createSupabaseBrowserClient } from './supabase/client';
import { isSupabaseConfigured } from './supabase/config';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

const PUB_FRESH_MS = 10000;
const USR_FRESH_MS = 5000;
const PUB_STALE_MS = 90000;
const SESSION_CACHE_PREFIX = 'pd_api_cache_v1:';

let inMemoryAccessToken = null;
let refreshInFlight = null;

const memoryGetCache = new Map();
const inFlightGets = new Map();

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function peekApiCache(path) {
  const isPublic = isPublicCachePath(path);
  const scope = isPublic ? 'pub' : 'usr';
  const cacheKey = `${scope}:${path}`;
  const staleMs = isPublic ? PUB_STALE_MS : 20000;
  const hit = readCachedGet(cacheKey, isPublic);
  if (hit && hit.age <= staleMs) {
    return hit.data;
  }
  return null;
}

export function clearApiCache(prefix = '') {
  for (const key of Array.from(memoryGetCache.keys())) {
    if (!prefix || key.includes(prefix)) {
      memoryGetCache.delete(key);
    }
  }
  if (typeof window !== 'undefined') {
    try {
      const toRemove = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith(SESSION_CACHE_PREFIX)) {
          if (!prefix || k.includes(prefix)) {
            toRemove.push(k);
          }
        }
      }
      toRemove.forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      // Ignore storage failures cleanly.
    }
  }
}

export function clearUserApiCache() {
  for (const key of Array.from(memoryGetCache.keys())) {
    if (key.startsWith('usr:')) {
      memoryGetCache.delete(key);
    }
  }
}

export function setAccessToken(token) {
  const prev = inMemoryAccessToken;
  inMemoryAccessToken = token || null;
  if (prev !== inMemoryAccessToken) {
    clearUserApiCache();
  }
}

export class ApiError extends Error {
  constructor(status, code, message, fields = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

function isPublicCachePath(path) {
  return (
    path.startsWith('/categories') ||
    path.startsWith('/public/') ||
    path.startsWith('/search') ||
    path.startsWith('/mentorship/slots') ||
    (path.startsWith('/courses') &&
      !path.startsWith('/courses/mine') &&
      !path.startsWith('/courses/builder')) ||
    (path.startsWith('/educators') &&
      !path.startsWith('/educators/me') &&
      !path.startsWith('/educators/studio'))
  );
}

function readCachedGet(cacheKey, isPublic) {
  const now = Date.now();
  const mem = memoryGetCache.get(cacheKey);
  if (mem) {
    return { ...mem, age: now - mem.ts };
  }
  if (isPublic && typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${cacheKey}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.ts === 'number') {
          memoryGetCache.set(cacheKey, parsed);
          return { ...parsed, age: now - parsed.ts };
        }
      }
    } catch {
      // Ignore malformed cache item cleanly.
    }
  }
  return null;
}

function writeCachedGet(cacheKey, data, isPublic) {
  const entry = { data, ts: Date.now() };
  memoryGetCache.set(cacheKey, entry);
  if (memoryGetCache.size > 160) {
    const oldest = memoryGetCache.keys().next().value;
    if (oldest) memoryGetCache.delete(oldest);
  }
  if (isPublic && typeof window !== 'undefined') {
    try {
      const serialized = JSON.stringify(entry);
      if (serialized.length < 180000) {
        window.sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${cacheKey}`, serialized);
      }
    } catch {
      // Ignore quota exceeded cleanly.
    }
  }
}

/**
 * Refreshes the in-memory access token via Supabase Auth (when configured) or
 * via POST /auth/refresh using the legacy HttpOnly refresh cookie.
 * Deduplicates concurrent refresh calls.
 * @param {{ force?: boolean }} [opts]
 */
export async function refreshAccessToken({ force = false } = {}) {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      if (isSupabaseConfigured()) {
        const supabase = createSupabaseBrowserClient();
        if (!supabase) {
          setAccessToken(null);
          return null;
        }
        const { data, error } = force
          ? await supabase.auth.refreshSession()
          : await supabase.auth.getSession();
        const session = !error ? data?.session : null;
        if (!session?.access_token) {
          setAccessToken(null);
          return null;
        }
        setAccessToken(session.access_token);
        return { accessToken: session.access_token, supabaseUser: session.user || null };
      }

      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'PracticeDesk',
        },
      });
      if (!response.ok) {
        setAccessToken(null);
        return null;
      }
      const data = await response.json();
      setAccessToken(data.accessToken);
      return data;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function performFetch(path, options) {
  const {
    method = 'GET',
    body,
    headers = {},
    skipAuthRefresh = false,
    keepalive = false,
  } = options;

  const makeHeaders = () => {
    const h = {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    };
    if (inMemoryAccessToken) {
      h.Authorization = `Bearer ${inMemoryAccessToken}`;
    }
    return h;
  };

  const execute = () =>
    fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers: makeHeaders(),
      ...(keepalive ? { keepalive: true } : {}),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

  let response = await execute();

  if (
    response.status === 401 &&
    !skipAuthRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await refreshAccessToken({ force: true });
    if (refreshed?.accessToken) {
      response = await execute();
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const err = data?.error || {};
    throw new ApiError(
      response.status,
      err.code || 'REQUEST_FAILED',
      err.message || 'Request failed. Please try again.',
      err.fields || null
    );
  }

  return data;
}

/**
 * Executes an API request with in-flight GET deduplication, SWR caching,
 * automatic Bearer token injection, and 401 refresh retry.
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', fresh = false, skipAuthRefresh = false } = options;
  const upperMethod = String(method).toUpperCase();

  if (upperMethod !== 'GET') {
    const result = await performFetch(path, options);
    if (path.startsWith('/auth/')) {
      clearUserApiCache();
    } else if (path.startsWith('/lessons/')) {
      clearApiCache('/learning/');
    } else {
      clearApiCache();
    }
    return result;
  }

  const isPublic = isPublicCachePath(path);
  const scope = isPublic ? 'pub' : 'usr';
  const cacheKey = `${scope}:${path}`;
  const freshMs = isPublic ? PUB_FRESH_MS : USR_FRESH_MS;
  const staleMs = isPublic ? PUB_STALE_MS : 20000;

  if (!fresh) {
    const cached = readCachedGet(cacheKey, isPublic);
    if (cached && cached.age <= freshMs) {
      return cached.data;
    }
    if (cached && cached.age <= staleMs) {
      if (!inFlightGets.has(cacheKey)) {
        const bg = performFetch(path, options)
          .then((data) => {
            writeCachedGet(cacheKey, data, isPublic);
            return data;
          })
          .catch(() => cached.data)
          .finally(() => {
            inFlightGets.delete(cacheKey);
          });
        inFlightGets.set(cacheKey, bg);
      }
      return cached.data;
    }
  }

  if (inFlightGets.has(cacheKey)) {
    return inFlightGets.get(cacheKey);
  }

  const pending = performFetch(path, options)
    .then((data) => {
      writeCachedGet(cacheKey, data, isPublic);
      return data;
    })
    .finally(() => {
      inFlightGets.delete(cacheKey);
    });

  inFlightGets.set(cacheKey, pending);
  return pending;
}

/**
 * Quietly warms a GET endpoint into cache if not already fresh or in-flight.
 */
export function prefetchApiGet(path, options = {}) {
  const isPublic = isPublicCachePath(path);
  const scope = isPublic ? 'pub' : 'usr';
  const cacheKey = `${scope}:${path}`;
  const freshMs = isPublic ? PUB_FRESH_MS : USR_FRESH_MS;
  const cached = readCachedGet(cacheKey, isPublic);
  if (cached && cached.age <= freshMs) return;
  if (inFlightGets.has(cacheKey)) return;
  apiRequest(path, options).catch(() => {});
}

/**
 * Requests a pre-signed upload URL from /files/presign-upload and uploads the File binary.
 * Pass `{ onProgress }` (0-100) to track real byte-level upload progress via XMLHttpRequest.
 * @param {File} file
 * @param {string} folder
 * @param {{ onProgress?: (pct: number) => void }} [options]
 */
export async function uploadFileWithPresign(file, folder, options = {}) {
  const { onProgress } = options;
  const mimeType = file.type || 'application/octet-stream';

  if (typeof onProgress === 'function') {
    onProgress(0);
  }

  const presign = await apiRequest('/files/presign-upload', {
    method: 'POST',
    body: {
      folder,
      fileName: file.name,
      mimeType,
      sizeBytes: file.size,
    },
  });

  if (typeof onProgress === 'function') {
    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', presign.uploadUrl, true);
      xhr.setRequestHeader('Content-Type', mimeType);
      if (xhr.upload) {
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
          }
        };
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(100);
          resolve();
          return;
        }
        let msg = 'File upload failed. Please try again.';
        try {
          const parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
          if (parsed?.error?.message) msg = parsed.error.message;
        } catch {
          // Ignore non-JSON error bodies cleanly.
        }
        reject(new ApiError(xhr.status || 502, 'UPLOAD_FAILED', msg));
      };
      xhr.onerror = () => {
        reject(new ApiError(0, 'UPLOAD_FAILED', 'Network error while uploading file.'));
      };
      xhr.send(file);
    });
    return presign.s3Key;
  }

  const putRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
    },
    body: file,
  });

  if (!putRes.ok) {
    throw new ApiError(putRes.status, 'UPLOAD_FAILED', 'File upload failed. Please try again.');
  }

  return presign.s3Key;
}
