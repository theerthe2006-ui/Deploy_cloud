import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem('deployflow_token');
      if (!token) return null;
      return JSON.parse(localStorage.getItem('deployflow_user'));
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('deployflow_token')));

  const persistSession = useCallback((token, nextUser) => {
    localStorage.setItem('deployflow_token', token);
    localStorage.setItem('deployflow_user', JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('deployflow_token');
    localStorage.removeItem('deployflow_user');
    setUser(null);
  }, []);

  // Validate stored JWT against backend on initial mount
  useEffect(() => {
    const token = localStorage.getItem('deployflow_token');
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    api
      .get('/auth/me')
      .then((res) => {
        if (!cancelled && res.data?.user) {
          localStorage.setItem('deployflow_user', JSON.stringify(res.data.user));
          setUser(res.data.user);
        }
      })
      .catch((err) => {
        if (!cancelled && err.response?.status === 401) {
          logout();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [logout]);

  const login = useCallback(
    async (credentials) => {
      const { data } = await api.post('/auth/login', credentials);
      persistSession(data.token, data.user);
      return data.user;
    },
    [persistSession]
  );

  const register = useCallback(
    async (payload) => {
      const { data } = await api.post('/auth/register', payload);
      persistSession(data.token, data.user);
      return data.user;
    },
    [persistSession]
  );

  const updateUser = useCallback((patch) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      localStorage.setItem('deployflow_user', JSON.stringify(next));
      return next;
    });
  }, []);

  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider value={{ user, loading, isAdmin, login, register, updateUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
