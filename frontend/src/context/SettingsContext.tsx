import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { settingsApi } from '../api/settingsApi';
import { APP_CONFIG } from '../config/appConfig';
import type { AppSettings, PublicSettings } from '../types/api';

interface SettingsContextValue {
  appName: string;
  businessName: string;
  businessSubtitle: string;
  businessAddress: string;
  settings: AppSettings | null;
  publicSettings: PublicSettings | null;
  isLoading: boolean;
  loadPublicSettings: () => Promise<void>;
  loadSettings: () => Promise<void>;
  updateSettings: (payload: Partial<AppSettings>) => Promise<AppSettings>;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [publicSettings, setPublicSettings] = useState<PublicSettings | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const loadPublicSettings = useCallback(async () => {
    try {
      const data = await settingsApi.getPublic();
      setPublicSettings(data);
    } catch {
      // Offline or unreachable backend: gracefully fall back to APP_CONFIG defaults
    }
  }, []);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await settingsApi.get();
      setSettings(data);
      setPublicSettings({
        appName: data.appName,
        businessName: data.businessName,
        businessSubtitle: data.businessSubtitle,
        businessAddress: data.businessAddress,
        darkModeDefault: data.darkModeDefault,
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updateSettings = useCallback(async (payload: Partial<AppSettings>) => {
    const updated = await settingsApi.update(payload);
    setSettings(updated);
    setPublicSettings({
      appName: updated.appName,
      businessName: updated.businessName,
      businessSubtitle: updated.businessSubtitle,
      businessAddress: updated.businessAddress,
      darkModeDefault: updated.darkModeDefault,
    });
    return updated;
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({
      appName: settings?.appName || publicSettings?.appName || APP_CONFIG.appName,
      businessName: settings?.businessName || publicSettings?.businessName || APP_CONFIG.businessName,
      businessSubtitle:
        settings?.businessSubtitle || publicSettings?.businessSubtitle || APP_CONFIG.businessSubtitle,
      businessAddress:
        settings?.businessAddress || publicSettings?.businessAddress || APP_CONFIG.businessAddress,
      settings,
      publicSettings,
      isLoading,
      loadPublicSettings,
      loadSettings,
      updateSettings,
    }),
    [settings, publicSettings, isLoading, loadPublicSettings, loadSettings, updateSettings]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
