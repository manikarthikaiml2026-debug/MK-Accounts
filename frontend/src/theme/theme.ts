import { configureFonts, MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

export const FONT = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
  display: 'PlayfairDisplay_700Bold',
} as const;

const customFonts = configureFonts({
  config: {
    displayLarge: { fontFamily: FONT.display, fontSize: 36, lineHeight: 44, fontWeight: '700' },
    displayMedium: { fontFamily: FONT.display, fontSize: 30, lineHeight: 38, fontWeight: '700' },
    displaySmall: { fontFamily: FONT.display, fontSize: 26, lineHeight: 34, fontWeight: '700' },
    headlineLarge: { fontFamily: FONT.extraBold, fontSize: 28, lineHeight: 36, letterSpacing: -0.4 },
    headlineMedium: { fontFamily: FONT.extraBold, fontSize: 23, lineHeight: 30, letterSpacing: -0.3 },
    headlineSmall: { fontFamily: FONT.bold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2 },
    titleLarge: { fontFamily: FONT.bold, fontSize: 18, lineHeight: 25, letterSpacing: -0.15 },
    titleMedium: { fontFamily: FONT.bold, fontSize: 15.5, lineHeight: 22, letterSpacing: -0.1 },
    titleSmall: { fontFamily: FONT.semiBold, fontSize: 13.5, lineHeight: 19, letterSpacing: 0.1 },
    bodyLarge: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 22 },
    bodyMedium: { fontFamily: FONT.regular, fontSize: 14, lineHeight: 20 },
    bodySmall: { fontFamily: FONT.regular, fontSize: 12.5, lineHeight: 18 },
    labelLarge: { fontFamily: FONT.bold, fontSize: 13.5, lineHeight: 19, letterSpacing: 0.2 },
    labelMedium: { fontFamily: FONT.semiBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.3 },
    labelSmall: { fontFamily: FONT.semiBold, fontSize: 11, lineHeight: 15, letterSpacing: 0.4 },
  },
});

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
 * MK Aqua–inspired Royal Marine Navy, Warm Ivory, Emerald Green & Gold palette.
 */
export const lightPalette: AppPalette = {
  primary: '#0B2A4A',
  primaryDark: '#081F3A',
  primaryLight: '#174878',
  accent: '#0E74B8',
  gold: '#E2B03B',
  goldLight: '#F7D469',
  goldSoft: '#FEF7DF',
  background: '#F4F7FA',
  surface: '#FFFFFF',
  surfaceVariant: '#EBF1F6',
  cardBorder: '#DCE4EE',
  textPrimary: '#0F1F2E',
  textSecondary: '#5B6B7C',
  success: '#0D7C52',
  successSoft: '#E6F6EE',
  warning: '#B86E0A',
  warningSoft: '#FEF3DC',
  danger: '#B83227',
  dangerSoft: '#FCECEB',
  infoSoft: '#E8F3FC',
  shadow: 'rgba(11, 42, 74, 0.09)',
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
  fonts: customFonts,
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
  fonts: customFonts,
};
