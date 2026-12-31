import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

export interface AppPalette {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  accent: string;
  gold: string;
  goldLight: string;
  goldSoft: string;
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
  shadow: string;
}

/**
 * Royal Maritime Navy, Ocean Teal & Champagne Gold palette tailored for APARNA SEA FOODS.
 */
export const lightPalette: AppPalette = {
  primary: '#0A2540',
  primaryDark: '#051626',
  primaryLight: '#17426F',
  accent: '#146C80',
  gold: '#C89D3C',
  goldLight: '#EBD085',
  goldSoft: '#FCF6E8',
  background: '#F5F7FB',
  surface: '#FFFFFF',
  surfaceVariant: '#ECF1F8',
  cardBorder: '#DCE4EF',
  textPrimary: '#0B1C2E',
  textSecondary: '#51677E',
  success: '#0E7C52',
  successSoft: '#E6F6EF',
  warning: '#B26B0B',
  warningSoft: '#FEF4E4',
  danger: '#B83227',
  dangerSoft: '#FCECEB',
  infoSoft: '#EAF2FA',
  shadow: 'rgba(5, 22, 38, 0.09)',
};

export const darkPalette: AppPalette = {
  primary: '#1E4E7E',
  primaryDark: '#081828',
  primaryLight: '#3B78B4',
  accent: '#5FA2E3',
  gold: '#D8B45E',
  goldLight: '#ECD28E',
  goldSoft: '#2E2614',
  background: '#07111D',
  surface: '#0E1C2E',
  surfaceVariant: '#162840',
  cardBorder: '#213652',
  textPrimary: '#F2F6FB',
  textSecondary: '#9FB3CA',
  success: '#4ADE80',
  successSoft: '#103125',
  warning: '#FBBF24',
  warningSoft: '#35270E',
  danger: '#F87171',
  dangerSoft: '#3A1919',
  infoSoft: '#152942',
  shadow: 'rgba(0, 0, 0, 0.4)',
};

export const paperLightTheme: MD3Theme = {
  ...MD3LightTheme,
  roundness: 14,
  colors: {
    ...MD3LightTheme.colors,
    primary: lightPalette.primary,
    onPrimary: '#FFFFFF',
    primaryContainer: lightPalette.infoSoft,
    onPrimaryContainer: lightPalette.primaryDark,
    secondary: lightPalette.gold,
    onSecondary: '#0A2540',
    secondaryContainer: lightPalette.goldSoft,
    background: lightPalette.background,
    surface: lightPalette.surface,
    surfaceVariant: lightPalette.surfaceVariant,
    outline: lightPalette.cardBorder,
    error: lightPalette.danger,
  },
  fonts: {
    ...MD3LightTheme.fonts,
    headlineLarge: { ...MD3LightTheme.fonts.headlineLarge, fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
    headlineMedium: { ...MD3LightTheme.fonts.headlineMedium, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
    headlineSmall: { ...MD3LightTheme.fonts.headlineSmall, fontSize: 21, fontWeight: '800', letterSpacing: -0.2 },
    titleLarge: { ...MD3LightTheme.fonts.titleLarge, fontSize: 18.5, fontWeight: '800', letterSpacing: -0.2 },
    titleMedium: { ...MD3LightTheme.fonts.titleMedium, fontSize: 15.5, fontWeight: '700', letterSpacing: -0.1 },
    titleSmall: { ...MD3LightTheme.fonts.titleSmall, fontSize: 13.5, fontWeight: '700', letterSpacing: 0.1 },
    bodyLarge: { ...MD3LightTheme.fonts.bodyLarge, fontSize: 15, lineHeight: 22 },
    bodyMedium: { ...MD3LightTheme.fonts.bodyMedium, fontSize: 14, lineHeight: 20 },
    bodySmall: { ...MD3LightTheme.fonts.bodySmall, fontSize: 12.5, lineHeight: 18 },
    labelLarge: { ...MD3LightTheme.fonts.labelLarge, fontSize: 13.5, fontWeight: '700', letterSpacing: 0.2 },
  },
};

export const paperDarkTheme: MD3Theme = {
  ...MD3DarkTheme,
  roundness: 14,
  colors: {
    ...MD3DarkTheme.colors,
    primary: darkPalette.gold,
    onPrimary: '#07111D',
    primaryContainer: darkPalette.surfaceVariant,
    onPrimaryContainer: darkPalette.textPrimary,
    secondary: darkPalette.accent,
    onSecondary: '#07111D',
    secondaryContainer: darkPalette.goldSoft,
    background: darkPalette.background,
    surface: darkPalette.surface,
    surfaceVariant: darkPalette.surfaceVariant,
    outline: darkPalette.cardBorder,
    error: darkPalette.danger,
  },
  fonts: {
    ...MD3DarkTheme.fonts,
    headlineLarge: { ...MD3DarkTheme.fonts.headlineLarge, fontWeight: '800', letterSpacing: -0.5 },
    headlineMedium: { ...MD3DarkTheme.fonts.headlineMedium, fontWeight: '800', letterSpacing: -0.4 },
    headlineSmall: { ...MD3DarkTheme.fonts.headlineSmall, fontWeight: '700', letterSpacing: -0.2 },
    titleLarge: { ...MD3DarkTheme.fonts.titleLarge, fontSize: 19, fontWeight: '700', letterSpacing: -0.2 },
    titleMedium: { ...MD3DarkTheme.fonts.titleMedium, fontSize: 16, fontWeight: '700' },
    titleSmall: { ...MD3DarkTheme.fonts.titleSmall, fontSize: 14, fontWeight: '700', letterSpacing: 0.1 },
    bodyLarge: { ...MD3DarkTheme.fonts.bodyLarge, fontSize: 15.5, lineHeight: 22 },
    bodyMedium: { ...MD3DarkTheme.fonts.bodyMedium, fontSize: 14.5, lineHeight: 21 },
    bodySmall: { ...MD3DarkTheme.fonts.bodySmall, fontSize: 12.8, lineHeight: 18 },
    labelLarge: { ...MD3DarkTheme.fonts.labelLarge, fontSize: 14, fontWeight: '700', letterSpacing: 0.2 },
  },
};
