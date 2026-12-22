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

const AuthContext = createContext({
  user: null,
  authHint: null,
  loading: true,
  login: async () => {},
  logout: async () => {},
  refreshMe: async () => {},
});

/**
 * Provides authenticated user state restored via rotating HttpOnly refresh cookies,
 * plus a non-sensitive display hint (`authHint`) so header chrome never flickers on reload.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authHint, setAuthHint] = useState(null);
  const [loading, setLoading] = useState(true);

  useIsomorphicLayoutEffect(() => {
    const hint = readAuthHint();
    if (hint) {
      setAuthHint(hint);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiRequest('/users/me', { fresh: true });
      setUser(data.user);
      writeAuthHint(data.user);
      setAuthHint(
        data.user
          ? {
              firstName: data.user.fullName
                ? data.user.fullName.trim().split(/\s+/)[0]
                : 'Account',
            }
          : null
      );
      return data.user;
    } catch {
      setUser(null);
      writeAuthHint(null);
      setAuthHint(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const refreshed = await refreshAccessToken();
      if (!active) return;
      if (refreshed?.accessToken) {
        if (refreshed.user) {
          setUser(refreshed.user);
          writeAuthHint(refreshed.user);
          setAuthHint({
            firstName: refreshed.user.fullName
              ? refreshed.user.fullName.trim().split(/\s+/)[0]
              : 'Account',
          });
        } else {
          await refreshMe();
        }
      } else {
        setUser(null);
        writeAuthHint(null);
        setAuthHint(null);
      }
      if (active) {
        setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [refreshMe]);

  const login = useCallback(
    async (email, password) => {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: { email, password },
        skipAuthRefresh: true,
      });
      setAccessToken(data.accessToken);
      if (data.user) {
        setUser(data.user);
        writeAuthHint(data.user);
        setAuthHint({
          firstName: data.user.fullName
            ? data.user.fullName.trim().split(/\s+/)[0]
            : 'Account',
        });
        return data.user;
      }
      const account = await refreshMe();
      return account;
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'PracticeDesk' },
        skipAuthRefresh: true,
      });
    } finally {
      setAccessToken(null);
      clearUserApiCache();
      setUser(null);
      writeAuthHint(null);
      setAuthHint(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, authHint, loading, login, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
