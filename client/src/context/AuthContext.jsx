import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../api/client';
import { applyTheme } from '../utils/theme';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('token'));

  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    api.get('/auth/me')
      .then((r) => { setUser(r.data.user); if (r.data.user.settings?.theme) applyTheme(r.data.user.settings.theme); })
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (identifier, password) => {
    const { data } = await api.post('/auth/login', { identifier, password });
    localStorage.setItem('token', data.token);
    setUser(data.user);
    if (data.user.settings?.theme) applyTheme(data.user.settings.theme);
    return data.user;
  }, []);

  const register = useCallback(async (formData) => {
    // Creates the account only. The user must log in afterwards.
    const { data } = await api.post('/auth/register', formData);
    return data.user;
  }, []);

  // re-reads the account from the server (admin access can be granted or revoked while logged in)
  const refreshUser = useCallback(async () => {
    if (!localStorage.getItem('token')) return null;
    try { const r = await api.get('/auth/me'); setUser(r.data.user); return r.data.user; } catch { return null; }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}
