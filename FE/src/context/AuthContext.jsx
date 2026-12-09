import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, clearToken, getToken, setToken } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem('routeWiseUser');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loadingSession, setLoadingSession] = useState(Boolean(getToken()));
  const [authModal, setAuthModal] = useState({ open: false, mode: 'signin' });

  const syncUser = useCallback((nextUser) => {
    setUser(nextUser);
    if (nextUser) {
      localStorage.setItem('routeWiseUser', JSON.stringify(nextUser));
    } else {
      localStorage.removeItem('routeWiseUser');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (!getToken()) {
        syncUser(null);
        setLoadingSession(false);
        return;
      }
      try {
        const res = await api.auth.getMe();
        if (!cancelled && res?.success && res.user) {
          syncUser(res.user);
        }
      } catch {
        if (!cancelled) {
          clearToken();
          syncUser(null);
        }
      } finally {
        if (!cancelled) setLoadingSession(false);
      }
    }
    restore();
    return () => { cancelled = true; };
  }, [syncUser]);

  const openAuthModal = (mode = 'signin') => setAuthModal({ open: true, mode });
  const closeAuthModal = () => setAuthModal((prev) => ({ ...prev, open: false }));

  const login = async (credentials) => {
    const res = await api.auth.login(credentials);
    setToken(res.token);
    syncUser(res.user);
    closeAuthModal();
    return res;
  };

  const register = async (payload) => {
    const res = await api.auth.register(payload);
    setToken(res.token);
    syncUser(res.user);
    closeAuthModal();
    return res;
  };

  const logout = async () => {
    try {
      await api.auth.logout();
    } catch {
      // Stateless logout fallback
    }
    clearToken();
    syncUser(null);
  };

  const updateProfile = async (payload) => {
    const res = await api.auth.updateProfile(payload);
    if (res?.user) syncUser(res.user);
    return res;
  };

  const uploadAvatar = async (file) => {
    const res = await api.auth.uploadAvatar(file);
    if (res?.user) syncUser(res.user);
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loadingSession,
        authModal,
        openAuthModal,
        closeAuthModal,
        login,
        register,
        logout,
        updateProfile,
        uploadAvatar
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
