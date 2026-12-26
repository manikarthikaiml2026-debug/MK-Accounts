import type { ExpoConfig } from 'expo/config';

/**
 * Temporary app name is configurable via EXPO_PUBLIC_APP_NAME or default here.
 * Update one value here (and in backend Settings) to rename the entire app.
 */
const APP_NAME = process.env.EXPO_PUBLIC_APP_NAME || 'Accounts';
const APP_SLUG = APP_NAME.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const config: ExpoConfig = {
  name: APP_NAME,
  slug: APP_SLUG,
  version: '1.0.0',
  platforms: ['ios', 'android', 'web'],
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  newArchEnabled: false,
  web: {
    bundler: 'metro',
    output: 'single',
  },
  android: {
    package: 'com.mkfisheries.accounts',
    versionCode: 1,
    adaptiveIcon: {
      backgroundColor: '#0F4C81',
    },
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.mkfisheries.accounts',
  },
  plugins: ['expo-secure-store'],
  extra: {
    appName: APP_NAME,
    businessName: 'M.K. Fisheries',
  },
};

export default config;
