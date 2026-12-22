'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  clearUserApiCache,
  refreshAccessToken,
  setAccessToken,
} from './api-client';

const AuthContext = createContext({
  user: null,
  loading: true,
  login: async () => {},
  logout: async () => {},
  refreshMe: async () => {},
});

/**
 * Studio authentication provider keeping JWT access tokens in memory and
 * restoring sessions in a single hop via rotating HttpOnly refresh cookies.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiRequest('/users/me', { fresh: true });
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const refreshed = await refreshAccessToken();
      if (active && refreshed?.accessToken) {
        if (refreshed.user) {
          setUser(refreshed.user);
        } else {
          await refreshMe();
        }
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
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout, refreshMe }),
    [user, loading, login, logout, refreshMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
