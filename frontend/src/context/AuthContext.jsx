import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, profileApi } from '../services/api';

const AuthContext = createContext(null);
const TOKEN_KEY = 'acc_token';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [studentProfile, setStudentProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setStudentProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      clearSession();
      return null;
    }

    const data = await authApi.getProfile();
    setUser(data.user);
    setStudentProfile(data.profile || null);
    return data;
  }, [clearSession]);

  // Restore session on initial app load
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) {
        if (active) setIsLoading(false);
        return;
      }
      try {
        const data = await authApi.getProfile();
        if (active) {
          setUser(data.user);
          setStudentProfile(data.profile || null);
        }
      } catch (err) {
        if (active && err.response?.status === 401) {
          clearSession();
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    bootstrap();
    const handleExpired = () => {
      if (active) clearSession();
    };
    window.addEventListener('acc:session-expired', handleExpired);
    return () => {
      active = false;
      window.removeEventListener('acc:session-expired', handleExpired);
    };
  }, [clearSession]);

  const register = useCallback(async ({ name, email, password }) => {
    const data = await authApi.register({ name, email, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    setUser(data.user);
    setStudentProfile(data.profile || null);
    return data;
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const data = await authApi.login({ email, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    setUser(data.user);
    setStudentProfile(data.profile || null);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (localStorage.getItem(TOKEN_KEY)) {
        await authApi.logout();
      }
    } catch {
      // Clear local session even if the server request fails
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const updateProfile = useCallback(async (payload) => {
    const data = await profileApi.update(payload);
    setUser(data.user);
    setStudentProfile(data.profile || null);
    return data;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        studentProfile,
        setUser,
        setStudentProfile,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'ADMIN',
        isLoading,
        register,
        login,
        logout,
        refreshProfile,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
