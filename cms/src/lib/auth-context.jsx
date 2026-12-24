'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  clearUserApiCache,
  getImpersonateUserId,
  refreshAccessToken,
  setAccessToken,
  setImpersonateUserId,
} from './api-client';
import { createClient as createSupabaseBrowserClient } from './supabase/client';
import { isSupabaseConfigured } from './supabase/config';

const IMPERSONATE_RETURN_KEY = 'pd_cms_impersonate_return';

const AuthContext = createContext({
  user: null,
  loading: true,
  needsProfileCompletion: false,
  impersonation: null,
  isRealAdmin: false,
  login: async () => {},
  logout: async () => {},
  refreshMe: async () => {},
  startImpersonating: async () => {},
  stopImpersonating: async () => {},
});

// Lightweight non-sensitive UI hint cookie (never stores tokens or secrets) so CMS
// middleware can redirect signed-out visitors to `/` before rendering the sidebar skeleton.
function clearNextCookie() {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `pd_cms_next=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

function setSessionHintCookie(active) {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  if (active) {
    document.cookie = `pd_cms_has_session=1; Path=/; Max-Age=2592000; SameSite=Lax${secure}`;
  } else {
    document.cookie = `pd_cms_has_session=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  }
}

function clearImpersonateReturn() {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(IMPERSONATE_RETURN_KEY);
    window.sessionStorage.removeItem(IMPERSONATE_RETURN_KEY);
    return val;
  } catch {
    return null;
  }
}

function saveImpersonateReturn(path) {
  if (typeof window === 'undefined' || !path) return;
  try {
    if (!window.sessionStorage.getItem(IMPERSONATE_RETURN_KEY)) {
      window.sessionStorage.setItem(IMPERSONATE_RETURN_KEY, path);
    }
  } catch {
    // Ignore storage access errors cleanly.
  }
}

/**
 * Studio authentication provider using Supabase Auth (when configured) bridged
 * to PostgreSQL Prisma RBAC, or legacy rotating HttpOnly refresh cookies.
 * Supports server-verified ADMIN impersonation via `X-Impersonate-User-Id`.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [impersonation, setImpersonation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState(false);

  const refreshMe = useCallback(async ({ throwOnError = false } = {}) => {
    try {
      const data = await apiRequest('/users/me', { fresh: true });
      setSessionHintCookie(true);
      setUser(data.user);
      setImpersonation(data.impersonation?.active ? data.impersonation : null);
      setNeedsProfileCompletion(false);
      return data.user;
    } catch (err) {
      // If a persisted impersonation target became invalid/suspended or caller is no longer
      // an admin, gracefully drop impersonation and fall back to the real account session.
      const recoverableCodes = [
        'IMPERSONATION_TARGET_UNAVAILABLE',
        'IMPERSONATION_FORBIDDEN',
        'INVALID_IMPERSONATION_TARGET',
      ];
      if (getImpersonateUserId() && recoverableCodes.includes(err?.code)) {
        setImpersonateUserId(null);
        clearImpersonateReturn();
        setImpersonation(null);
        try {
          const fallback = await apiRequest('/users/me', { fresh: true });
          setSessionHintCookie(true);
          setUser(fallback.user);
          setNeedsProfileCompletion(false);
          return fallback.user;
        } catch (fallbackErr) {
          setSessionHintCookie(false);
          setUser(null);
          setNeedsProfileCompletion(false);
          if (throwOnError) throw fallbackErr;
          return null;
        }
      }

      if (isSupabaseConfigured() && err?.code === 'PROFILE_NOT_SYNCED') {
        setSessionHintCookie(false);
        setUser(null);
        setImpersonation(null);
        setNeedsProfileCompletion(true);
        return null;
      }
      setSessionHintCookie(false);
      setUser(null);
      setImpersonation(null);
      setNeedsProfileCompletion(false);
      if (throwOnError) throw err;
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      const refreshed = await refreshAccessToken();
      if (active && refreshed?.accessToken) {
        if (getImpersonateUserId()) {
          await refreshMe();
        } else if (refreshed.user) {
          setSessionHintCookie(true);
          setUser(refreshed.user);
          setImpersonation(null);
        } else {
          await refreshMe();
        }
      } else if (active) {
        setSessionHintCookie(false);
      }
      if (active) {
        setLoading(false);
      }
    }

    init();

    let subscription = null;
    if (isSupabaseConfigured()) {
      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        const { data } = supabase.auth.onAuthStateChange((event, session) => {
          if (!active) return;
          if (event === 'SIGNED_OUT') {
            setImpersonateUserId(null);
            clearImpersonateReturn();
            setImpersonation(null);
            setSessionHintCookie(false);
            clearNextCookie();
            setAccessToken(null);
            clearUserApiCache();
            setUser(null);
            setNeedsProfileCompletion(false);
            return;
          }
          if (session?.access_token) {
            setAccessToken(session.access_token);
            if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
              refreshMe();
            }
          }
        });
        subscription = data?.subscription || null;
      }
    }

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [refreshMe]);

  const login = useCallback(
    async (email, password) => {
      setImpersonateUserId(null);
      clearImpersonateReturn();
      setImpersonation(null);

      if (isSupabaseConfigured()) {
        const supabase = createSupabaseBrowserClient();
        if (!supabase) {
          throw new Error('Supabase client is not configured.');
        }
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          throw new Error(error.message || 'Sign in failed.');
        }
        setAccessToken(data.session?.access_token || null);
        return refreshMe({ throwOnError: true });
      }

      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: { email, password },
        skipAuthRefresh: true,
      });
      setAccessToken(data.accessToken);
      if (data.user) {
        setSessionHintCookie(true);
        setUser(data.user);
        return data.user;
      }
      return refreshMe();
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      if (isSupabaseConfigured()) {
        const supabase = createSupabaseBrowserClient();
        await supabase?.auth.signOut();
      } else {
        await apiRequest('/auth/logout', {
          method: 'POST',
          headers: { 'X-Requested-With': 'PracticeDesk' },
          skipAuthRefresh: true,
        });
      }
    } finally {
      setImpersonateUserId(null);
      clearImpersonateReturn();
      setImpersonation(null);
      setSessionHintCookie(false);
      clearNextCookie();
      setAccessToken(null);
      clearUserApiCache();
      setUser(null);
      setNeedsProfileCompletion(false);
    }
  }, []);

  const startImpersonating = useCallback(
    async (targetUserId, { returnPath = null } = {}) => {
      if (!targetUserId) return null;
      const actorId = impersonation?.actor?.id || user?.id;
      if (actorId && targetUserId === actorId) {
        const targetReturn = clearImpersonateReturn();
        setImpersonateUserId(null);
        setImpersonation(null);
        await apiRequest('/admin/impersonate/stop', {
          method: 'POST',
          body: { targetUserId: user?.id },
        }).catch(() => {});
        const realAccount = await refreshMe({ throwOnError: true });
        return { user: realAccount, returnPath: targetReturn };
      }

      const res = await apiRequest('/admin/impersonate/start', {
        method: 'POST',
        body: { userId: targetUserId },
      });

      if (returnPath) {
        saveImpersonateReturn(returnPath);
      }

      setImpersonateUserId(targetUserId);
      const nextUser = await refreshMe({ throwOnError: true });
      return { user: nextUser || res.target, target: res.target };
    },
    [impersonation, user, refreshMe]
  );

  const stopImpersonating = useCallback(async () => {
    const prevTargetId = getImpersonateUserId() || user?.id || null;
    const savedReturnPath = clearImpersonateReturn();
    await apiRequest('/admin/impersonate/stop', {
      method: 'POST',
      body: prevTargetId ? { targetUserId: prevTargetId } : {},
    }).catch(() => {});
    setImpersonateUserId(null);
    setImpersonation(null);
    const realAccount = await refreshMe();
    return { user: realAccount, returnPath: savedReturnPath };
  }, [user, refreshMe]);

  const isRealAdmin = Boolean(impersonation?.active || user?.roles?.includes('ADMIN'));

  const value = useMemo(
    () => ({
      user,
      loading,
      needsProfileCompletion,
      impersonation,
      isRealAdmin,
      login,
      logout,
      refreshMe,
      startImpersonating,
      stopImpersonating,
    }),
    [
      user,
      loading,
      needsProfileCompletion,
      impersonation,
      isRealAdmin,
      login,
      logout,
      refreshMe,
      startImpersonating,
      stopImpersonating,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
