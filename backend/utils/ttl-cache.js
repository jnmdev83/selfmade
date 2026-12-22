const DEFAULT_TTL_MS = 25000;
const MAX_CACHE_ENTRIES = 250;

const store = new Map();

function pruneIfNeeded() {
  if (store.size <= MAX_CACHE_ENTRIES) return;
  const oldestKey = store.keys().next().value;
  if (oldestKey !== undefined) store.delete(oldestKey);
}

export function clearPublicReadCache() {
  store.clear();
}

function isCacheablePublicGet(req) {
  if (req.method !== 'GET') return false;
  if (req.get('authorization')) return false;
  const url = req.originalUrl || req.url || '';
  if (url.startsWith('/api/v1/categories')) return true;
  if (url.startsWith('/api/v1/public/')) return true;
  if (url.startsWith('/api/v1/search')) return true;
  if (
    url.startsWith('/api/v1/courses') &&
    !url.startsWith('/api/v1/courses/mine') &&
    !url.startsWith('/api/v1/courses/builder')
  ) {
    return true;
  }
  if (
    url.startsWith('/api/v1/educators') &&
    !url.startsWith('/api/v1/educators/studio') &&
    !url.startsWith('/api/v1/educators/me')
  ) {
    return true;
  }
  return false;
}

/**
 * Lightweight in-memory TTL response cache + invalidation middleware for public read APIs.
 * Eliminates repeated Prisma/PostgreSQL round-trips across rapid navigation and page loads.
 */
export function publicReadCacheMiddleware(ttlMs = DEFAULT_TTL_MS) {
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      res.on('finish', () => {
        if (res.statusCode < 400 && !String(req.originalUrl || '').startsWith('/api/v1/auth/')) {
          clearPublicReadCache();
        }
      });
      return next();
    }

    if (!isCacheablePublicGet(req)) {
      return next();
    }

    const key = req.originalUrl || req.url;
    const hit = store.get(key);
    const now = Date.now();
    if (hit && hit.expiresAt > now) {
      res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      res.set('X-Cache', 'HIT');
      return res.status(hit.statusCode).json(hit.body);
    }

    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        store.set(key, {
          statusCode: res.statusCode,
          body,
          expiresAt: Date.now() + ttlMs,
        });
        pruneIfNeeded();
        res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
        res.set('X-Cache', 'MISS');
      }
      return origJson(body);
    };

    return next();
  };
}
