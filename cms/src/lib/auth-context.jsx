'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  clearUserApiCache,
  refreshAccessToken,
  setAccessToken,
} from './api-client';
import { createClient as createSupabaseBrowserClient } from './supabase/client';
import { isSupabaseConfigured } from './supabase/config';

const AuthContext = createContext({
  user: null,
  loading: true,
  needsProfileCompletion: false,
  login: async () => {},
  logout: async () => {},
  refreshMe: async () => {},
});

/**
 * Studio authentication provider using Supabase Auth (when configured) bridged
 * to PostgreSQL Prisma RBAC, or legacy rotating HttpOnly refresh cookies.
 */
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

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState(false);

  const refreshMe = useCallback(async ({ throwOnError = false } = {}) => {
    try {
      const data = await apiRequest('/users/me', { fresh: true });
      setSessionHintCookie(true);
      setUser(data.user);
      setNeedsProfileCompletion(false);
      return data.user;
    } catch (err) {
      if (isSupabaseConfigured() && err?.code === 'PROFILE_NOT_SYNCED') {
        setSessionHintCookie(false);
        setUser(null);
        setNeedsProfileCompletion(true);
        return null;
      }
      setSessionHintCookie(false);
      setUser(null);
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
        if (refreshed.user) {
          setSessionHintCookie(true);
          setUser(refreshed.user);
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
      setSessionHintCookie(false);
      clearNextCookie();
      setAccessToken(null);
      clearUserApiCache();
      setUser(null);
      setNeedsProfileCompletion(false);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, needsProfileCompletion, login, logout, refreshMe }),
    [user, loading, needsProfileCompletion, login, logout, refreshMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
