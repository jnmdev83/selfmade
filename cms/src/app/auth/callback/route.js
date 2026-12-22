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
 * Handles Supabase Auth PKCE code exchanges and email OTP confirmations for Studio CMS.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const rawType = searchParams.get('type');
  const type = rawType && ALLOWED_OTP_TYPES.has(rawType) ? rawType : null;
  const nextPath = sanitizeNextPath(searchParams.get('next'), '/');

  const supabase = await createClient();
  if (!supabase) {
    return buildRedirect(request, '/?error=supabase_not_configured');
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

  return buildRedirect(request, '/?error=auth_callback_failed');
}
