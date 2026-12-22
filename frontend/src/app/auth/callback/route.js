import { NextResponse } from 'next/server';
import { createClient } from '../../../lib/supabase/server';
import { sanitizeNextPath } from '../../../lib/supabase/config';

const ALLOWED_OTP_TYPES = new Set([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

function buildRedirect(request, path) {
  const { origin } = new URL(request.url);
  const forwardedHost = request.headers.get('x-forwarded-host');
  const isLocal = process.env.NODE_ENV === 'development';
  if (!isLocal && forwardedHost) {
    return NextResponse.redirect(`https://${forwardedHost}${path}`);
  }
  return NextResponse.redirect(`${origin}${path}`);
}

/**
 * Handles Supabase Auth PKCE code exchanges (`?code=`) and OTP token verification
 * (`?token_hash=&type=`), establishing HttpOnly SSR session cookies safely.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const rawType = searchParams.get('type');
  const type = rawType && ALLOWED_OTP_TYPES.has(rawType) ? rawType : null;
  const fallbackNext = type === 'recovery' ? '/reset-password' : '/account';
  const nextPath = sanitizeNextPath(searchParams.get('next'), fallbackNext);

  const supabase = await createClient();
  if (!supabase) {
    return buildRedirect(request, '/login?error=supabase_not_configured');
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return buildRedirect(request, nextPath);
    }
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) {
      return buildRedirect(request, nextPath);
    }
  }

  return buildRedirect(request, '/login?error=auth_callback_failed');
}
