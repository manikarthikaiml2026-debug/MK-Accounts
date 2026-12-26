import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

export interface AppPalette {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  accent: string;
  background: string;
  surface: string;
  surfaceVariant: string;
  cardBorder: string;
  textPrimary: string;
  textSecondary: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  infoSoft: string;
}

export const lightPalette: AppPalette = {
  primary: '#0F4C81',
  primaryDark: '#0A355B',
  primaryLight: '#2B6CB0',
  accent: '#1D74C5',
  background: '#F4F7FB',
  surface: '#FFFFFF',
  surfaceVariant: '#EBF2FA',
  cardBorder: '#DDE7F2',
  textPrimary: '#10243B',
  textSecondary: '#5A7089',
  success: '#137A4B',
  successSoft: '#E6F5EE',
  warning: '#B4690E',
  warningSoft: '#FEF3E2',
  danger: '#C0392B',
  dangerSoft: '#FDECEC',
  infoSoft: '#E8F2FC',
};

export const darkPalette: AppPalette = {
  primary: '#4A9BE8',
  primaryDark: '#0F4C81',
  primaryLight: '#76B5F0',
  accent: '#63B3ED',
  background: '#0D1724',
  surface: '#142235',
  surfaceVariant: '#1B2D45',
  cardBorder: '#243A57',
  textPrimary: '#EDF3FA',
  textSecondary: '#9FB3C8',
  success: '#4ADE80',
  successSoft: '#123326',
  warning: '#FBBF24',
  warningSoft: '#3B2B11',
  danger: '#F87171',
  dangerSoft: '#3D1919',
  infoSoft: '#1A2E47',
};

export const paperLightTheme: MD3Theme = {
  ...MD3LightTheme,
  roundness: 12,
  colors: {
    ...MD3LightTheme.colors,
    primary: lightPalette.primary,
    onPrimary: '#FFFFFF',
    primaryContainer: lightPalette.surfaceVariant,
    onPrimaryContainer: lightPalette.primaryDark,
    secondary: lightPalette.accent,
    onSecondary: '#FFFFFF',
    background: lightPalette.background,
    surface: lightPalette.surface,
    surfaceVariant: lightPalette.surfaceVariant,
    outline: lightPalette.cardBorder,
    error: lightPalette.danger,
  },
};

export const paperDarkTheme: MD3Theme = {
  ...MD3DarkTheme,
  roundness: 12,
  colors: {
    ...MD3DarkTheme.colors,
    primary: darkPalette.primary,
    onPrimary: '#08121E',
    primaryContainer: darkPalette.surfaceVariant,
    onPrimaryContainer: darkPalette.textPrimary,
    secondary: darkPalette.accent,
    onSecondary: '#08121E',
    background: darkPalette.background,
    surface: darkPalette.surface,
    surfaceVariant: darkPalette.surfaceVariant,
    outline: darkPalette.cardBorder,
    error: darkPalette.danger,
  },
};
