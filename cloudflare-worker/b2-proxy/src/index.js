/**
 * Cloudflare Worker proxy for PRIVATE Backblaze B2 lesson videos with edge caching.
 *
 * Security & performance model:
 * - Verifies short-lived HMAC-SHA256 signatures issued by the Practice Desk API
 *   (`cfget:<objectKey>:<exp>` signed with `env.CF_PROXY_SECRET`) BEFORE cache lookup.
 * - Uses Cloudflare Workers Cache API (`caches.default`) with a canonical key
 *   (stripped of `exp`/`sig`) so signed viewers share cached edge objects at PoPs
 *   in India for faster video startup & seeking (set `EDGE_CACHE_ENABLED = "false"` to disable).
 * - Signs upstream GET/HEAD requests to the private Backblaze B2 S3-compatible
 *   bucket using AWS Signature Version 4 (`AWS4-HMAC-SHA256`), keeping B2 100% private.
 * - Forwards HTTP `Range` headers (`206 Partial Content`) for instant seeking.
 * - Uses Backblaze + Cloudflare Bandwidth Alliance ($0 egress).
 */

const textEncoder = new TextEncoder();
const MAX_EDGE_CACHE_BYTES = 250 * 1024 * 1024; // 250 MB (comfortably below 512 MB Worker Cache API cap)
const EDGE_CACHE_TTL_SEC = 86400; // 24 hours (object keys are UUID-versioned & immutable)

function toHex(buffer) {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function fromHex(hex) {
  const clean = String(hex || '').trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(clean) || clean.length % 2 !== 0) {
    return null;
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hmacSha256Raw(keyBytes, message) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, textEncoder.encode(message));
  return new Uint8Array(sig);
}

async function sha256Hex(message) {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(message));
  return toHex(digest);
}

/**
 * Constant-time verification of `cfget:<objectKey>:<exp>` HMAC-SHA256 signature.
 */
async function verifyPlaybackSignature(objectKey, expStr, sigHex, secret) {
  const exp = Number(expStr);
  if (!secret || !Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) {
    return { ok: false, reason: 'Signed playback link has expired.' };
  }
  const sigBytes = fromHex(sigHex);
  if (!sigBytes || sigBytes.length !== 32) {
    return { ok: false, reason: 'Invalid playback signature format.' };
  }
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const payload = `cfget:${objectKey}:${Math.floor(exp)}`;
  const valid = await crypto.subtle.verify(
    'HMAC',
    cryptoKey,
    sigBytes,
    textEncoder.encode(payload)
  );
  if (!valid) {
    return { ok: false, reason: 'Invalid playback signature.' };
  }
  return { ok: true };
}

function encodeAwsUriPath(rawPath) {
  return rawPath
    .split('/')
    .map((segment) =>
      encodeURIComponent(segment).replace(
        /[!'()*]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
      )
    )
    .join('/');
}

function formatAmzDate(date = new Date()) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso, // YYYYMMDDTHHMMSSZ
    dateStamp: iso.slice(0, 8), // YYYYMMDD
  };
}

/**
 * Derives an AWS SigV4 Authorization header for a private Backblaze B2 S3 GET/HEAD request.
 */
async function signB2S3Request({
  method,
  endpoint,
  region,
  bucket,
  objectKey,
  keyId,
  applicationKey,
}) {
  const normalizedEndpoint = String(endpoint || '').trim().replace(/\/+$/, '');
  const base = /^https?:\/\//i.test(normalizedEndpoint)
    ? normalizedEndpoint
    : `https://${normalizedEndpoint}`;
  const urlObj = new URL(base);
  const canonicalUri = `/${encodeAwsUriPath(bucket)}/${encodeAwsUriPath(objectKey)}`;
  const targetUrl = `${urlObj.origin}${canonicalUri}`;
  const host = urlObj.host;
  const payloadHash = 'UNSIGNED-PAYLOAD';
  const { amzDate, dateStamp } = formatAmzDate();

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = await hmacSha256Raw(textEncoder.encode(`AWS4${applicationKey}`), dateStamp);
  const kRegion = await hmacSha256Raw(kDate, region);
  const kService = await hmacSha256Raw(kRegion, 's3');
  const kSigning = await hmacSha256Raw(kService, 'aws4_request');
  const signature = toHex(await hmacSha256Raw(kSigning, stringToSign));

  const authorization = `AWS4-HMAC-SHA256 Credential=${keyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    targetUrl,
    headers: {
      Host: host,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      Authorization: authorization,
    },
  };
}

function resolveCorsOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const allowed = String(env.ALLOWED_ORIGINS || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.includes('*')) return '*';
  return allowed.includes(origin) ? origin : null;
}

function applyCorsHeaders(headers, corsOrigin) {
  if (corsOrigin) {
    headers.set('Access-Control-Allow-Origin', corsOrigin);
    if (corsOrigin !== '*') {
      headers.set('Vary', 'Origin');
    }
  }
  headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Range, If-Range, If-None-Match');
  headers.set(
    'Access-Control-Expose-Headers',
    'Accept-Ranges, Content-Length, Content-Range, ETag, X-Cache'
  );
}

function jsonError(status, code, message, corsOrigin) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  applyCorsHeaders(headers, corsOrigin);
  return new Response(JSON.stringify({ error: { code, message } }), { status, headers });
}

function buildClientHeaders(sourceHeaders, corsOrigin, cacheStatus) {
  const responseHeaders = new Headers();
  const passHeaders = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'etag',
    'last-modified',
  ];
  for (const h of passHeaders) {
    const val = sourceHeaders.get(h);
    if (val) responseHeaders.set(h, val);
  }
  if (!responseHeaders.has('accept-ranges')) {
    responseHeaders.set('Accept-Ranges', 'bytes');
  }
  responseHeaders.set('Cache-Control', 'private, max-age=1800');
  responseHeaders.set('X-Content-Type-Options', 'nosniff');
  responseHeaders.set('X-Cache', cacheStatus);
  applyCorsHeaders(responseHeaders, corsOrigin);
  return responseHeaders;
}

function buildCacheableResponse(upstreamRes, body) {
  const headers = new Headers();
  const passHeaders = ['content-type', 'content-length', 'accept-ranges', 'etag', 'last-modified'];
  for (const h of passHeaders) {
    const val = upstreamRes.headers.get(h);
    if (val) headers.set(h, val);
  }
  if (!headers.has('accept-ranges')) {
    headers.set('Accept-Ranges', 'bytes');
  }
  headers.set('Cache-Control', `public, max-age=${EDGE_CACHE_TTL_SEC}, immutable`);
  return new Response(body, { status: 200, headers });
}

function parseContentRangeMeta(contentRange) {
  const match = /^bytes\s+(\d+)-(\d+)\/(\d+)$/i.exec(String(contentRange || '').trim());
  if (!match) return null;
  return {
    start: Number(match[1]),
    end: Number(match[2]),
    total: Number(match[3]),
  };
}

function getEdgeCache(env) {
  if (String(env.EDGE_CACHE_ENABLED || '').toLowerCase() === 'false') {
    return null;
  }
  if (typeof caches !== 'undefined' && caches.default) {
    return caches.default;
  }
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const corsOrigin = resolveCorsOrigin(request, env);

    if (request.method === 'OPTIONS') {
      const headers = new Headers({ 'Access-Control-Max-Age': '86400' });
      applyCorsHeaders(headers, corsOrigin);
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonError(405, 'METHOD_NOT_ALLOWED', 'Only GET and HEAD are supported.', corsOrigin);
    }

    const reqUrl = new URL(request.url);
    if (reqUrl.pathname === '/health') {
      const headers = new Headers({ 'Content-Type': 'application/json' });
      applyCorsHeaders(headers, corsOrigin);
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'practicedesk-b2-proxy',
          edgeCacheEnabled: String(env.EDGE_CACHE_ENABLED || '').toLowerCase() !== 'false',
        }),
        { status: 200, headers }
      );
    }

    // Decode path segments safely and enforce `videos/` prefix
    let objectKey;
    try {
      objectKey = reqUrl.pathname
        .replace(/^\/+/, '')
        .split('/')
        .map((seg) => decodeURIComponent(seg))
        .join('/');
    } catch {
      return jsonError(400, 'INVALID_KEY', 'Malformed object key encoding.', corsOrigin);
    }

    if (
      !objectKey ||
      !objectKey.startsWith('videos/') ||
      objectKey.includes('..') ||
      objectKey.includes('\\')
    ) {
      return jsonError(403, 'INVALID_OBJECT_KEY', 'Access denied for this object path.', corsOrigin);
    }

    // ALWAYS verify HMAC signature before touching edge cache or Backblaze B2
    const exp = reqUrl.searchParams.get('exp') || '';
    const sig = reqUrl.searchParams.get('sig') || '';
    const verification = await verifyPlaybackSignature(objectKey, exp, sig, env.CF_PROXY_SECRET);
    if (!verification.ok) {
      return jsonError(403, 'INVALID_SIGNATURE', verification.reason, corsOrigin);
    }

    const cache = getEdgeCache(env);
    const range = request.headers.get('Range');
    // Canonical cache key excludes exp/sig so every authorized learner shares cached video bytes
    const canonicalCacheUrl = `https://b2-edge-cache.internal/${encodeAwsUriPath(objectKey)}`;
    const cachePutKey = new Request(canonicalCacheUrl, { method: 'GET' });

    if (cache) {
      const cacheLookupHeaders = new Headers();
      if (range) cacheLookupHeaders.set('Range', range);
      const cacheLookupReq = new Request(canonicalCacheUrl, {
        method: request.method,
        headers: cacheLookupHeaders,
      });
      const cachedRes = await cache.match(cacheLookupReq);
      if (cachedRes) {
        const hitHeaders = buildClientHeaders(cachedRes.headers, corsOrigin, 'HIT');
        return new Response(request.method === 'HEAD' ? null : cachedRes.body, {
          status: cachedRes.status,
          headers: hitHeaders,
        });
      }
    }

    if (!env.B2_ENDPOINT || !env.B2_BUCKET || !env.B2_KEY_ID || !env.B2_APPLICATION_KEY) {
      return jsonError(
        500,
        'PROXY_MISCONFIGURED',
        'Backblaze B2 worker secrets or vars are missing.',
        corsOrigin
      );
    }

    const region = env.B2_REGION || 'us-west-004';
    const signed = await signB2S3Request({
      method: request.method,
      endpoint: env.B2_ENDPOINT,
      region,
      bucket: env.B2_BUCKET,
      objectKey,
      keyId: env.B2_KEY_ID,
      applicationKey: env.B2_APPLICATION_KEY,
    });

    const upstreamHeaders = new Headers(signed.headers);
    if (range) upstreamHeaders.set('Range', range);
    const ifRange = request.headers.get('If-Range');
    if (ifRange) upstreamHeaders.set('If-Range', ifRange);
    const ifNoneMatch = request.headers.get('If-None-Match');
    if (ifNoneMatch) upstreamHeaders.set('If-None-Match', ifNoneMatch);

    const upstreamRes = await fetch(signed.targetUrl, {
      method: request.method,
      headers: upstreamHeaders,
    });

    if (!upstreamRes.ok && upstreamRes.status !== 206 && upstreamRes.status !== 304) {
      return jsonError(
        upstreamRes.status,
        'UPSTREAM_B2_ERROR',
        `Backblaze B2 returned status ${upstreamRes.status}.`,
        corsOrigin
      );
    }

    const responseHeaders = buildClientHeaders(upstreamRes.headers, corsOrigin, 'MISS');

    if (cache && request.method === 'GET' && ctx?.waitUntil) {
      if (upstreamRes.status === 200) {
        const len = Number(upstreamRes.headers.get('content-length') || 0);
        if (len > 0 && len <= MAX_EDGE_CACHE_BYTES && upstreamRes.body) {
          const [clientBody, cacheBody] = upstreamRes.body.tee();
          ctx.waitUntil(
            cache.put(cachePutKey, buildCacheableResponse(upstreamRes, cacheBody)).catch(() => {})
          );
          return new Response(clientBody, {
            status: 200,
            headers: responseHeaders,
          });
        }
      } else if (upstreamRes.status === 206) {
        // Browsers normally initiate video playback with Range: bytes=0-.
        // Serve the 206 immediately and warm the full 200 object in edge cache once.
        const rangeMeta = parseContentRangeMeta(upstreamRes.headers.get('content-range'));
        if (
          rangeMeta &&
          rangeMeta.start === 0 &&
          rangeMeta.total > 0 &&
          rangeMeta.total <= MAX_EDGE_CACHE_BYTES
        ) {
          ctx.waitUntil(
            (async () => {
              const warmSigned = await signB2S3Request({
                method: 'GET',
                endpoint: env.B2_ENDPOINT,
                region,
                bucket: env.B2_BUCKET,
                objectKey,
                keyId: env.B2_KEY_ID,
                applicationKey: env.B2_APPLICATION_KEY,
              });
              const fullRes = await fetch(warmSigned.targetUrl, {
                method: 'GET',
                headers: warmSigned.headers,
              });
              if (fullRes.status === 200 && fullRes.body) {
                await cache.put(cachePutKey, buildCacheableResponse(fullRes, fullRes.body));
              }
            })().catch(() => {})
          );
        }
      }
    }

    return new Response(request.method === 'HEAD' ? null : upstreamRes.body, {
      status: upstreamRes.status,
      headers: responseHeaders,
    });
  },
};
