import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/authApi';
import { initializeApiBaseUrl, setUnauthorizedHandler } from '../api/client';
import { tokenStorage } from '../utils/storage';
import type { AuthUser } from '../types/api';
import { useSettings } from './SettingsContext';

interface AuthContextValue {
  user: AuthUser | null;
  isBootstrapping: boolean;
  needsSetup: boolean | null;
  refreshAuthStatus: () => Promise<void>;
  signIn: (identifier: string, password: string) => Promise<void>;
  setupAdmin: (payload: {
    name: string;
    email?: string;
    phone?: string;
    password: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { loadPublicSettings, loadSettings } = useSettings();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);

  const signOut = useCallback(async () => {
    await tokenStorage.clear();
    setUser(null);
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await authApi.status();
      setNeedsSetup(status.needsSetup);
    } catch {
      setNeedsSetup(null);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void signOut();
    });

    // Optimized startup: run independent checks in parallel and don't block UI on public branding fetch
    const bootstrap = async () => {
      try {
        await initializeApiBaseUrl();
        void loadPublicSettings(); // Non-blocking background refresh

        const existingToken = await tokenStorage.get();

        if (existingToken) {
          const [meRes] = await Promise.all([
            authApi.me(),
            loadSettings().catch(() => undefined),
          ]);
          setUser(meRes.user);
          setNeedsSetup(false);
        } else {
          await refreshAuthStatus();
        }
      } catch {
        await tokenStorage.clear();
        setUser(null);
        void refreshAuthStatus();
      } finally {
        setIsBootstrapping(false);
      }
    };

    void bootstrap();
  }, [loadPublicSettings, loadSettings, refreshAuthStatus, signOut]);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      const result = await authApi.login({ identifier, password });
      await tokenStorage.set(result.token);
      setUser(result.user);
      setNeedsSetup(false);
      void loadSettings().catch(() => undefined); // Don't delay home navigation
    },
    [loadSettings]
  );

  const setupAdmin = useCallback(
    async (payload: { name: string; email?: string; phone?: string; password: string }) => {
      const result = await authApi.setup(payload);
      await tokenStorage.set(result.token);
      setUser(result.user);
      setNeedsSetup(false);
      void loadSettings().catch(() => undefined);
    },
    [loadSettings]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isBootstrapping,
      needsSetup,
      refreshAuthStatus,
      signIn,
      setupAdmin,
      signOut,
    }),
    [user, isBootstrapping, needsSetup, refreshAuthStatus, signIn, setupAdmin, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
