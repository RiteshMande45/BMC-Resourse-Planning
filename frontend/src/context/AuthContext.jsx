import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getToken, setToken, clearToken, isTokenExpired, decodeJwt } from '../utils/token';
import { login as apiLogin, logout as apiLogout } from '../api/services/authService';
import { ROLES } from '../constants/roles';
import { findManagedUserByEmail } from '../utils/userStore';

export const AuthContext = createContext({
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: true,
  login: async () => {},
  logout: () => {},
  switchMockRole: () => {},
  updateProfile: () => {},
});

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

const PROFILE_STORAGE_PREFIX = 'bmc_profile_';

function loadSavedProfile(emailOrId) {
  if (!emailOrId) return {};
  try {
    const raw = localStorage.getItem(`${PROFILE_STORAGE_PREFIX}${emailOrId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveProfileData(emailOrId, data) {
  if (!emailOrId) return;
  try {
    localStorage.setItem(`${PROFILE_STORAGE_PREFIX}${emailOrId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setTokenState] = useState(() => getToken());
  const [isLoading, setIsLoading] = useState(true);

  // Initialize auth from token on app load
  useEffect(() => {
    try {
      const storedToken = getToken();
      if (storedToken && !isTokenExpired(storedToken)) {
        const payload = decodeJwt(storedToken);
        if (payload) {
          const liveRecord = findManagedUserByEmail(payload.email);
          const baseUser = {
            id: payload.id || 'usr-default',
            email: payload.email || '',
            name: liveRecord?.name || payload.name || 'User',
            role: liveRecord?.role || payload.role || ROLES.EMPLOYEE,
            mustChangePassword: Boolean(liveRecord?.mustChangePassword),
            isActive: liveRecord ? liveRecord.isActive : true,
          };
          const overrides = loadSavedProfile(baseUser.email || baseUser.id);
          setUser({
            ...baseUser,
            ...overrides,
            role: baseUser.role,
            email: baseUser.email,
            mustChangePassword: baseUser.mustChangePassword,
          });
          setTokenState(storedToken);
        } else {
          clearToken();
        }
      } else {
        clearToken();
      }
    } catch {
      clearToken();
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (email, password) => {
    setIsLoading(true);
    try {
      const res = await apiLogin(email, password);
      setToken(res.token);
      setTokenState(res.token);
      const overrides = loadSavedProfile(res.user?.email || res.user?.id);
      const mergedUser = { ...res.user, ...overrides, role: res.user.role, email: res.user.email };
      setUser(mergedUser);
      return mergedUser;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      clearToken();
      setTokenState(null);
      setUser(null);
      window.location.href = '/login';
    }
  }, []);

  const updateProfile = useCallback((updates) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        ...updates,
        role: prev.role,
        email: prev.email,
      };
      const key = prev.email || prev.id;
      const existing = loadSavedProfile(key);
      saveProfileData(key, { ...existing, ...updates });
      return next;
    });
  }, []);

  /**
   * Dev-only role switcher when VITE_USE_MOCK=true
   */
  const switchMockRole = useCallback((newRole) => {
    if (!USE_MOCK) return;
    setUser((prev) => {
      if (!prev) return prev;
      const names = {
        [ROLES.OWNER]: 'Test Owner',
        [ROLES.SALES]: 'Test Sales',
        [ROLES.MANAGER]: 'Durgadas Barhate',
        [ROLES.EMPLOYEE]: 'Test Employee',
        [ROLES.HR]: 'Test HR',
      };
      return {
        ...prev,
        role: newRole,
        name: names[newRole] || prev.name,
      };
    });
  }, []);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(user && token),
    isLoading,
    login,
    logout,
    switchMockRole,
    updateProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

