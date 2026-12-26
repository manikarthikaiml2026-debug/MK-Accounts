import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/authApi';
import { initializeApiBaseUrl, setUnauthorizedHandler } from '../api/client';
import { customerCache, tokenStorage, userCache } from '../utils/storage';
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
    await Promise.all([tokenStorage.clear(), userCache.clear(), customerCache.clear()]);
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

    // Instant startup: show cached user immediately (<50ms), validate token silently in background
    const bootstrap = async () => {
      try {
        await initializeApiBaseUrl();
        const [existingToken, cachedUser] = await Promise.all([
          tokenStorage.get(),
          userCache.get(),
        ]);

        if (existingToken && cachedUser) {
          setUser(cachedUser);
          setNeedsSetup(false);
          setIsBootstrapping(false); // Unblock UI instantly!

          // Silently verify token & refresh branding/settings in background
          void authApi
            .me()
            .then(({ user: freshUser }) => {
              setUser(freshUser);
              return userCache.set(freshUser);
            })
            .catch(() => {
              // 401 handled automatically by axios interceptor
            });
          void loadSettings().catch(() => undefined);
          return;
        }

        if (existingToken) {
          const [meRes] = await Promise.all([
            authApi.me(),
            loadSettings().catch(() => undefined),
          ]);
          setUser(meRes.user);
          await userCache.set(meRes.user);
          setNeedsSetup(false);
        } else {
          // Don't block login screen waiting for public settings; check setup status in parallel
          void loadPublicSettings();
          await refreshAuthStatus();
        }
      } catch {
        await Promise.all([tokenStorage.clear(), userCache.clear()]);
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
      await Promise.all([tokenStorage.set(result.token), userCache.set(result.user)]);
      setUser(result.user);
      setNeedsSetup(false);
      void loadSettings().catch(() => undefined);
    },
    [loadSettings]
  );

  const setupAdmin = useCallback(
    async (payload: { name: string; email?: string; phone?: string; password: string }) => {
      const result = await authApi.setup(payload);
      await Promise.all([tokenStorage.set(result.token), userCache.set(result.user)]);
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
