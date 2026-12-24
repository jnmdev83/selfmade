import { createClient as createSupabaseBrowserClient } from './supabase/client';
import { isSupabaseConfigured } from './supabase/config';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

const PUB_FRESH_MS = 60000;
const USR_FRESH_MS = 30000;
const PUB_STALE_MS = 300000;
const USR_STALE_MS = 300000;
const SESSION_CACHE_PREFIX = 'pd_cms_cache_v1:';
const IMPERSONATE_STORAGE_KEY = 'pd_cms_impersonate_user_id';

let inMemoryAccessToken = null;
let inMemoryImpersonateUserId = null;
let refreshInFlight = null;

if (typeof window !== 'undefined') {
  try {
    inMemoryImpersonateUserId = window.sessionStorage.getItem(IMPERSONATE_STORAGE_KEY) || null;
  } catch {
    inMemoryImpersonateUserId = null;
  }
}

export function getImpersonateUserId() {
  return inMemoryImpersonateUserId;
}

export function setImpersonateUserId(userId) {
  const next = userId ? String(userId).trim() : null;
  const changed = next !== inMemoryImpersonateUserId;
  inMemoryImpersonateUserId = next;
  if (typeof window !== 'undefined') {
    try {
      if (next) {
        window.sessionStorage.setItem(IMPERSONATE_STORAGE_KEY, next);
      } else {
        window.sessionStorage.removeItem(IMPERSONATE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors cleanly.
    }
  }
  if (changed) {
    clearUserApiCache();
  }
}

const memoryGetCache = new Map();
const inFlightGets = new Map();

export function getAccessToken() {
  return inMemoryAccessToken;
}

function isPublicCachePath(path) {
  return path.startsWith('/categories') || (path.startsWith('/courses') && !path.startsWith('/courses/mine') && !path.startsWith('/courses/builder'));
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
      // Ignore malformed sessionStorage entry cleanly.
    }
  }
  return null;
}

function writeCachedGet(cacheKey, data, isPublic) {
  const entry = { data, ts: Date.now() };
  memoryGetCache.set(cacheKey, entry);
  if (memoryGetCache.size > 200) {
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

export function peekApiCache(path) {
  const isPublic = isPublicCachePath(path);
  const scope = isPublic ? 'pub' : 'usr';
  const cacheKey = `${scope}:${path}`;
  const staleMs = isPublic ? PUB_STALE_MS : USR_STALE_MS;
  const hit = readCachedGet(cacheKey, isPublic);
  if (hit && hit.age <= staleMs) {
    return hit.data;
  }
  return null;
}

/**
 * Reads ONLY the in-memory GET cache (never sessionStorage).
 * Always returns null on SSR / initial hard load so `useState(() => peekMemoryCache(...))`
 * is 100% hydration-safe while rendering cached data on Frame 1 during SPA tab switches.
 */
export function peekMemoryCache(path) {
  const isPublic = isPublicCachePath(path);
  const scope = isPublic ? 'pub' : 'usr';
  const cacheKey = `${scope}:${path}`;
  const staleMs = isPublic ? PUB_STALE_MS : USR_STALE_MS;
  const mem = memoryGetCache.get(cacheKey);
  if (mem && Date.now() - mem.ts <= staleMs) {
    return mem.data;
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
      // Ignore storage cleanup errors cleanly.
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

/**
 * Refreshes the in-memory access token via Supabase Auth (when configured) or
 * via POST /auth/refresh using the legacy HttpOnly refresh cookie.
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
  const { method = 'GET', body, headers = {}, skipAuthRefresh = false } = options;

  const makeHeaders = () => {
    const h = {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    };
    if (inMemoryAccessToken) {
      h.Authorization = `Bearer ${inMemoryAccessToken}`;
    }
    if (
      inMemoryImpersonateUserId &&
      !path.startsWith('/auth/') &&
      !path.startsWith('/admin/impersonate')
    ) {
      h['X-Impersonate-User-Id'] = inMemoryImpersonateUserId;
    }
    return h;
  };

  const execute = () =>
    fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers: makeHeaders(),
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
 * Executes an authenticated JSON request with in-flight GET deduplication,
 * stale-while-revalidate caching, automatic mutation invalidation, and 401 refresh retry.
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', fresh = false } = options;
  const upperMethod = String(method).toUpperCase();

  if (upperMethod !== 'GET') {
    const result = await performFetch(path, options);
    if (path.startsWith('/auth/')) {
      clearUserApiCache();
    } else {
      clearApiCache();
    }
    return result;
  }

  const isPublic = isPublicCachePath(path);
  const scope = isPublic ? 'pub' : 'usr';
  const cacheKey = `${scope}:${path}`;
  const freshMs = isPublic ? PUB_FRESH_MS : USR_FRESH_MS;
  const staleMs = isPublic ? PUB_STALE_MS : USR_STALE_MS;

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
 * Uploads a File via pre-signed URL / local signed PUT endpoint and returns { s3Key, sizeBytes, mimeType, fileName }.
 */
export async function uploadFileWithPresign(file, folder) {
  const mimeType = file.type || 'application/octet-stream';
  const presign = await apiRequest('/files/presign-upload', {
    method: 'POST',
    body: {
      folder,
      fileName: file.name,
      mimeType,
      sizeBytes: file.size,
    },
  });

  const putRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': mimeType },
    body: file,
  });

  if (!putRes.ok) {
    throw new ApiError(putRes.status, 'UPLOAD_FAILED', 'File upload failed.');
  }

  return {
    s3Key: presign.s3Key,
    mimeType,
    sizeBytes: file.size,
    fileName: file.name,
  };
}

function xhrUploadBinary(
  url,
  file,
  { headers = {}, withCredentials = false, onProgress = null, signal = null } = {}
) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError(499, 'UPLOAD_CANCELLED', 'Upload cancelled.'));
      return;
    }

    const xhr = new XMLHttpRequest();
    const onAbort = () => {
      xhr.abort();
    };
    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    xhr.open('PUT', url, true);
    xhr.withCredentials = withCredentials;
    Object.entries(headers).forEach(([k, v]) => {
      if (v) xhr.setRequestHeader(k, v);
    });
    if (xhr.upload && typeof onProgress === 'function') {
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      };
    }
    xhr.onabort = () => {
      cleanup();
      reject(new ApiError(499, 'UPLOAD_CANCELLED', 'Upload cancelled.'));
    };
    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        let json = null;
        try {
          json = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        } catch {
          json = null;
        }
        resolve({ status: xhr.status, data: json });
      } else {
        let errMsg = `Video upload failed (${xhr.status}).`;
        try {
          const parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
          if (parsed?.error?.message) errMsg = parsed.error.message;
        } catch {
          // ignore parse error
        }
        const err = new ApiError(xhr.status || 502, 'VIDEO_UPLOAD_FAILED', errMsg);
        reject(err);
      }
    };
    xhr.onerror = () => {
      cleanup();
      reject(new ApiError(0, 'NETWORK_OR_CORS', 'Network error during video upload.'));
    };
    xhr.send(file);
  });
}

function waitMs(ms, signal = null) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError(499, 'UPLOAD_CANCELLED', 'Upload cancelled.'));
      return;
    }
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new ApiError(499, 'UPLOAD_CANCELLED', 'Upload cancelled.'));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Cancels an active backend Backblaze B2 compression/upload job for a lesson.
 */
export async function cancelBackblazeUpload(lessonId) {
  const res = await apiRequest(`/video/b2/job/${encodeURIComponent(lessonId)}/cancel`, {
    method: 'POST',
  });
  clearApiCache('/courses');
  return res;
}

/**
 * Polls backend ffmpeg compression + B2 upload status until READY, CANCELLED, or ERRORED.
 */
export async function pollBackblazeJob(
  lessonId,
  { onProgress = null, onStage = null, onMeta = null, signal = null } = {}
) {
  for (let attempt = 0; attempt < 900; attempt += 1) {
    await waitMs(1200, signal);
    const res = await apiRequest(`/video/b2/job/${encodeURIComponent(lessonId)}`);
    if (signal?.aborted) {
      throw new ApiError(499, 'UPLOAD_CANCELLED', 'Upload cancelled.');
    }
    const job = res?.job;
    if (!job) continue;

    if (typeof onStage === 'function') onStage(job.stage || 'COMPRESSING');
    if (typeof onProgress === 'function') onProgress(job.progressPct || 0);
    if (typeof onMeta === 'function') {
      onMeta({
        etaSec: job.etaSec ?? null,
        speedX: job.speedX ?? null,
        encoder: job.encoder ?? null,
      });
    }

    if (job.stage === 'READY') {
      clearApiCache('/courses');
      return {
        mode: job.mode || 'b2',
        bucket: job.bucket || null,
        originalBytes: job.originalBytes,
        compressedBytes: job.compressedBytes,
        savedPct: job.savedPct,
        durationSec: job.durationSec,
      };
    }

    if (job.stage === 'CANCELLED') {
      clearApiCache('/courses');
      throw new ApiError(499, 'UPLOAD_CANCELLED', job.error || 'Upload cancelled.');
    }

    if (job.stage === 'ERRORED') {
      throw new ApiError(
        500,
        'VIDEO_COMPRESSION_FAILED',
        job.error || 'Video compression or Backblaze B2 upload failed.'
      );
    }

    if (job.stage === 'NONE' || job.stage === 'PENDING_UPLOAD') {
      clearApiCache('/courses');
      throw new ApiError(499, 'UPLOAD_CANCELLED', 'Upload was stopped.');
    }
  }

  throw new ApiError(
    504,
    'COMPRESSION_TIMEOUT',
    'Video processing is taking longer than expected. Refresh in a minute.'
  );
}

/**
 * Streams a raw video file (up to 2 GB) to the backend temp disk, triggers async ffmpeg
 * compression targeting <= 95 MB (720p H.264 faststart), polls progress until ONLY the
 * compressed MP4 is uploaded to Backblaze B2, and returns compression savings metadata.
 */
export async function uploadVideoToBackblaze(
  lessonId,
  file,
  { durationSec = 0, onProgress = null, onStage = null, onMeta = null, signal = null } = {}
) {
  const mimeType = file.type || 'video/mp4';
  const query = new URLSearchParams({
    lessonId,
    fileName: file.name,
    durationSec: String(Math.max(0, Math.round(Number(durationSec) || 0))),
  });
  const uploadUrl = `${API_BASE}/video/b2/upload-compress?${query.toString()}`;

  if (typeof onStage === 'function') onStage('UPLOADING_RAW');
  if (typeof onProgress === 'function') onProgress(1);

  await xhrUploadBinary(uploadUrl, file, {
    headers: {
      'Content-Type': mimeType,
      ...(inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {}),
      ...(inMemoryImpersonateUserId ? { 'X-Impersonate-User-Id': inMemoryImpersonateUserId } : {}),
    },
    withCredentials: true,
    signal,
    onProgress: (pct) => {
      if (typeof onProgress === 'function') onProgress(pct);
    },
  });

  if (typeof onStage === 'function') onStage('COMPRESSING');
  if (typeof onProgress === 'function') onProgress(2);

  return pollBackblazeJob(lessonId, { onProgress, onStage, onMeta, signal });
}
