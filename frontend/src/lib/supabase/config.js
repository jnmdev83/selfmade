export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
export const SUPABASE_PUBLISHABLE_KEY = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  ''
).trim();

/**
 * Supabase Auth is intentionally disabled for now so all email verification,
 * sign-in, sign-up, and password resets use the built-in Express/Prisma JWT auth flow.
 * (Restore `return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);` to re-enable.)
 */
export function isSupabaseConfigured() {
  return false;
}

/**
 * Sanitizes post-auth redirect paths to prevent open-redirect vulnerabilities.
 * Allows only relative single-slash paths on this origin.
 * @param {string|null|undefined} raw
 * @param {string} [fallback='/account']
 * @returns {string}
 */
export function sanitizeNextPath(raw, fallback = '/account') {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}
