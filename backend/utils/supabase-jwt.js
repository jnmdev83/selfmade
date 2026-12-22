import { createRemoteJWKSet, decodeJwt, decodeProtectedHeader, jwtVerify } from 'jose';
import { env } from '../config/env.js';

let cachedJwksUrl = '';
let cachedJwks = null;

function getExpectedIssuer() {
  return env.supabaseUrl ? `${env.supabaseUrl}/auth/v1` : '';
}

function getRemoteJwks() {
  const issuer = getExpectedIssuer();
  const jwksUrl = `${issuer}/.well-known/jwks.json`;
  if (!cachedJwks || cachedJwksUrl !== jwksUrl) {
    cachedJwksUrl = jwksUrl;
    cachedJwks = createRemoteJWKSet(new URL(jwksUrl));
  }
  return cachedJwks;
}

/**
 * Returns true when backend Supabase JWT verification is configured.
 * @returns {boolean}
 */
export function isSupabaseJwtConfigured() {
  return Boolean(env.supabaseUrl);
}

/**
 * Checks whether a JWT's unverified issuer claim matches the configured Supabase project.
 * Used strictly for routing verification to the right verifier — never for trusting claims.
 * @param {string} token
 * @returns {boolean}
 */
export function isSupabaseIssuer(token) {
  const expectedIssuer = getExpectedIssuer();
  if (!expectedIssuer || !token) return false;
  try {
    const claims = decodeJwt(token);
    return claims?.iss === expectedIssuer;
  } catch {
    return false;
  }
}

/**
 * Cryptographically verifies a Supabase Auth access token using cached remote JWKS
 * (ES256/RS256) or optional legacy HS256 shared secret.
 * Never reads user_metadata for authorization.
 * @param {string} token
 * @returns {Promise<{ id: string, email: string, role: string, sessionId: string|null }>}
 */
export async function verifySupabaseAccessToken(token) {
  const expectedIssuer = getExpectedIssuer();
  if (!expectedIssuer) {
    throw new Error('SUPABASE_URL is not configured.');
  }

  const header = decodeProtectedHeader(token);
  const alg = header?.alg || '';
  let verified;

  if (alg === 'HS256') {
    if (!env.supabaseJwtSecret) {
      throw new Error('HS256 Supabase token received but SUPABASE_JWT_SECRET is not set.');
    }
    const secret = new TextEncoder().encode(env.supabaseJwtSecret);
    verified = await jwtVerify(token, secret, {
      algorithms: ['HS256'],
      issuer: expectedIssuer,
      audience: 'authenticated',
    });
  } else if (alg === 'ES256' || alg === 'RS256') {
    verified = await jwtVerify(token, getRemoteJwks(), {
      algorithms: ['ES256', 'RS256'],
      issuer: expectedIssuer,
      audience: 'authenticated',
    });
  } else {
    throw new Error(`Unsupported JWT signing algorithm: ${alg || 'unknown'}`);
  }

  const payload = verified.payload || {};
  if (payload.is_anonymous === true) {
    throw new Error('Anonymous Supabase sessions are not permitted.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Supabase token missing subject claim.');
  }

  return {
    id: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
    role: typeof payload.role === 'string' ? payload.role : '',
    sessionId: typeof payload.session_id === 'string' ? payload.session_id : null,
  };
}
