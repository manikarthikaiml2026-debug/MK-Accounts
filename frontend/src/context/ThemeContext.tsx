import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { type MD3Theme } from 'react-native-paper';
import {
  darkPalette,
  lightPalette,
  paperDarkTheme,
  paperLightTheme,
  type AppPalette,
} from '../theme/theme';
import { themeStorage } from '../utils/storage';

interface ThemeContextValue {
  isDark: boolean;
  palette: AppPalette;
  paperTheme: MD3Theme;
  toggleTheme: () => Promise<void>;
  setDark: (dark: boolean) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    themeStorage.get().then((saved) => {
      if (saved === 'dark') setIsDark(true);
    });
  }, []);

  const setDark = async (dark: boolean) => {
    setIsDark(dark);
    await themeStorage.set(dark ? 'dark' : 'light');
  };

  const toggleTheme = async () => {
    await setDark(!isDark);
  };

  const value = useMemo<ThemeContextValue>(
    () => ({
      isDark,
      palette: isDark ? darkPalette : lightPalette,
      paperTheme: isDark ? paperDarkTheme : paperLightTheme,
      toggleTheme,
      setDark,
    }),
    [isDark]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useAppTheme must be used inside ThemeProvider');
  return ctx;
}
