import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, isSupabaseConfigured } from './config';

const PROTECTED_PREFIXES = [
  '/account',
  '/complete-profile',
  '/my-learning',
  '/learn',
  '/journal',
  '/performance',
  '/notifications',
];

function isProtectedPath(pathname) {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Refreshes Supabase Auth session cookies on every request and enforces route
 * protection using verified JWT claims (`getClaims()`).
 * No-ops safely until NEXT_PUBLIC_SUPABASE_URL and publishable key are configured.
 * @param {import('next/server').NextRequest} request
 */
export async function updateSession(request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  // Verify JWT signature & expiry efficiently via cached JWKS (never trust getSession() here).
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const claims = claimsData?.claims || null;
  const isAuthenticated = Boolean(!error && claims?.sub && claims.is_anonymous !== true);

  const { pathname, search } = request.nextUrl;

  if (isProtectedPath(pathname) && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${pathname}${search}`);

    const redirectResponse = NextResponse.redirect(loginUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  return supabaseResponse;
}
