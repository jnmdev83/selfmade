import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, isSupabaseConfigured } from './config';

const PROTECTED_PREFIXES = [
  '/courses',
  '/batches',
  '/webinars',
  '/students',
  '/grading',
  '/mentorship',
  '/revenue',
  '/mentor-profile',
  '/quality',
  '/seo',
  '/admin',
];

function isProtectedPath(pathname) {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function redirectToCleanLogin(request, pathname, search, existingResponse = null) {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/';
  loginUrl.search = '';

  const redirectResponse = NextResponse.redirect(loginUrl);
  if (existingResponse) {
    existingResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
  }
  redirectResponse.cookies.set('pd_cms_next', `${pathname}${search}`, {
    path: '/',
    maxAge: 600,
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
  });
  return redirectResponse;
}

/**
 * Refreshes Supabase Auth session cookies for Studio CMS and protects staff routes.
 * `/` remains public so unauthenticated users see the Studio sign-in screen without
 * ugly URL-encoded `?next=%2F...` parameters in the address bar.
 * @param {import('next/server').NextRequest} request
 */
export async function updateSession(request) {
  const { pathname, search } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    const hasSessionHint = request.cookies.get('pd_cms_has_session')?.value === '1';
    if (isProtectedPath(pathname) && !hasSessionHint) {
      return redirectToCleanLogin(request, pathname, search);
    }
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

  const { data: claimsData, error } = await supabase.auth.getClaims();
  const claims = claimsData?.claims || null;
  const isAuthenticated = Boolean(!error && claims?.sub && claims.is_anonymous !== true);

  if (isProtectedPath(pathname) && !isAuthenticated) {
    return redirectToCleanLogin(request, pathname, search, supabaseResponse);
  }

  return supabaseResponse;
}
