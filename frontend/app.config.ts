import type { ExpoConfig } from 'expo/config';

/**
 * Configurable app name & branding for APARNA SEA FOODS.
 */
const LAUNCHER_NAME = 'Aparna Foods';
const APP_NAME = process.env.EXPO_PUBLIC_APP_NAME || 'APARNA SEA FOODS';
const APP_SLUG = 'aparna-sea-foods';

const config: ExpoConfig = {
  name: LAUNCHER_NAME,
  slug: APP_SLUG,
  version: '1.0.0',
  platforms: ['ios', 'android', 'web'],
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  newArchEnabled: false,
  splash: {
    image: './assets/icon.png',
    resizeMode: 'contain',
    backgroundColor: '#0A2540',
  },
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/logo-emblem.png',
  },
  android: {
    package: 'com.aparnaseafoods.accounts',
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#0A2540',
    },
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.aparnaseafoods.accounts',
  },
  plugins: ['expo-secure-store', 'expo-font'],
  extra: {
    appName: APP_NAME,
    businessName: 'APARNA SEA FOODS',
    gstin: '37AQFPM9201L1ZK',
  },
};

export default config;
