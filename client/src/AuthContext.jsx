import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, tokens } from './api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokens.access);

  const logout = useCallback(async () => {
    try { await api('/auth/logout', { method: 'POST', body: { refreshToken: tokens.refresh } }); } catch { /* ignore */ }
    tokens.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    if (!tokens.access) return;
    api('/auth/me').then((d) => setUser(d.user)).catch(() => tokens.clear()).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const h = () => setUser(null);
    window.addEventListener('auth:logout', h);
    return () => window.removeEventListener('auth:logout', h);
  }, []);

  const login = async (email, password) => {
    const d = await api('/auth/login', { method: 'POST', body: { email, password } });
    tokens.set(d.accessToken, d.refreshToken);
    setUser(d.user);
    return d.user;
  };

  const register = async (payload) => {
    const d = await api('/auth/register', { method: 'POST', body: payload });
    tokens.set(d.accessToken, d.refreshToken);
    setUser(d.user);
    return d.user;
  };

  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}
