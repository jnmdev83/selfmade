'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';
import {
  apiRequest,
  clearUserApiCache,
  refreshAccessToken,
  setAccessToken,
} from './api-client';
import { createClient as createSupabaseBrowserClient } from './supabase/client';
import { isSupabaseConfigured } from './supabase/config';

const AUTH_HINT_KEY = 'pd_auth_hint_v1';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function readAuthHint() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.firstName === 'string' && parsed.firstName.trim()) {
      return { firstName: parsed.firstName.trim() };
    }
    return null;
  } catch {
    return null;
  }
}

function writeAuthHint(userObj) {
  if (typeof window === 'undefined') return;
  try {
    if (!userObj) {
      window.localStorage.removeItem(AUTH_HINT_KEY);
      return;
    }
    const firstName = userObj.fullName ? userObj.fullName.trim().split(/\s+/)[0] : 'Account';
    // Non-sensitive display hint only (never stores tokens, email, or roles).
    window.localStorage.setItem(AUTH_HINT_KEY, JSON.stringify({ firstName }));
  } catch {
    // Ignore storage quota / privacy mode failures cleanly.
  }
}

function toHint(userObj) {
  if (!userObj) return null;
  return {
    firstName: userObj.fullName ? userObj.fullName.trim().split(/\s+/)[0] : 'Account',
  };
}

/**
 * Attempts one-time server-side profile provisioning from non-authorization onboarding
 * metadata collected during Supabase signup (validated again by Zod + 18+ DOB on backend).
 */
async function tryAutoSyncFromSupabaseMeta() {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  const meta = data?.user?.user_metadata || {};
  if (
    !meta.full_name ||
    !meta.date_of_birth ||
    meta.dpdp_consent !== true ||
    meta.risk_disclaimer_accepted !== true
  ) {
    return null;
  }
  try {
    const synced = await apiRequest('/auth/supabase/sync', {
      method: 'POST',
      body: {
        fullName: String(meta.full_name),
        dateOfBirth: String(meta.date_of_birth),
        preferredLanguage: meta.preferred_language ? String(meta.preferred_language) : 'English',
        dpdpConsent: true,
        riskDisclaimerAccepted: true,
      },
      skipAuthRefresh: true,
    });
    return synced?.user || null;
  } catch {
    return null;
  }
}

const AuthContext = createContext({
  user: null,
  authHint: null,
  loading: true,
  needsProfileCompletion: false,
  login: async () => {},
  logout: async () => {},
  refreshMe: async () => {},
  completeSupabaseProfile: async () => {},
});

/**
 * Provides authenticated user state via Supabase Auth (when configured) bridged
 * to PostgreSQL Prisma RBAC, or via legacy rotating HttpOnly refresh cookies.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authHint, setAuthHint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState(false);

  useIsomorphicLayoutEffect(() => {
    const hint = readAuthHint();
    if (hint) {
      setAuthHint(hint);
    }
  }, []);

  const applyAuthenticatedUser = useCallback((account) => {
    setUser(account);
    setNeedsProfileCompletion(false);
    writeAuthHint(account);
    setAuthHint(toHint(account));
  }, []);

  const clearAuthState = useCallback((keepNeedsProfile = false) => {
    setUser(null);
    setNeedsProfileCompletion(keepNeedsProfile);
    writeAuthHint(null);
    setAuthHint(null);
  }, []);

  const refreshMe = useCallback(async ({ throwOnError = false } = {}) => {
    try {
      const data = await apiRequest('/users/me', { fresh: true });
      applyAuthenticatedUser(data.user);
      return data.user;
    } catch (err) {
      if (isSupabaseConfigured() && err?.code === 'PROFILE_NOT_SYNCED') {
        const synced = await tryAutoSyncFromSupabaseMeta();
        if (synced) {
          const freshData = await apiRequest('/users/me', { fresh: true });
          applyAuthenticatedUser(freshData.user);
          return freshData.user;
        }
        clearAuthState(true);
        return null;
      }
      clearAuthState(false);
      if (throwOnError) throw err;
      return null;
    }
  }, [applyAuthenticatedUser, clearAuthState]);

  useEffect(() => {
    let active = true;

    async function init() {
      const refreshed = await refreshAccessToken();
      if (!active) return;
      if (refreshed?.accessToken) {
        if (refreshed.user) {
          applyAuthenticatedUser(refreshed.user);
        } else {
          await refreshMe();
        }
      } else {
        clearAuthState(false);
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
            setAccessToken(null);
            clearUserApiCache();
            clearAuthState(false);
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
  }, [applyAuthenticatedUser, clearAuthState, refreshMe]);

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
        const account = await refreshMe({ throwOnError: true });
        return account;
      }

      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: { email, password },
        skipAuthRefresh: true,
      });
      setAccessToken(data.accessToken);
      if (data.user) {
        applyAuthenticatedUser(data.user);
        return data.user;
      }
      return refreshMe();
    },
    [applyAuthenticatedUser, refreshMe]
  );

  const completeSupabaseProfile = useCallback(
    async (payload) => {
      await apiRequest('/auth/supabase/sync', {
        method: 'POST',
        body: payload,
      });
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
      setAccessToken(null);
      clearUserApiCache();
      clearAuthState(false);
    }
  }, [clearAuthState]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authHint,
        loading,
        needsProfileCompletion,
        login,
        logout,
        refreshMe,
        completeSupabaseProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
