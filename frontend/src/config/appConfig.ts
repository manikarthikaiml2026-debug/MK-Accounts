import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PRODUCTION_API_URL = 'https://mk-accounts-backend.vercel.app/api';

/**
 * Single source of truth for configurable app defaults.
 * - On Web (deployed): automatically uses `${window.location.origin}/api`.
 * - On Web (local Expo dev port 8081): uses `http://localhost:5000/api`.
 * - On Android / iOS APK: points straight to the live production Vercel API
 *   so anyone installing the APK on WhatsApp connects immediately anywhere!
 */
function resolveDefaultApiUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = window.location.hostname;
    const port = window.location.port;
    const isLocalDevExpo = (host === 'localhost' || host === '127.0.0.1') && port === '8081';
    if (!isLocalDevExpo) {
      return `${window.location.origin}/api`;
    }
    return 'http://localhost:5000/api';
  }
  return PRODUCTION_API_URL;
}

export const APP_CONFIG = {
  appName:
    process.env.EXPO_PUBLIC_APP_NAME ||
    (Constants.expoConfig?.extra?.appName as string | undefined) ||
    'APARNA SEA FOODS',
  businessName:
    (Constants.expoConfig?.extra?.businessName as string | undefined) ||
    'APARNA SEA FOODS',
  businessSubtitle: '',
  businessAddress: '',
  gstin: (Constants.expoConfig?.extra?.gstin as string | undefined) || '37AQFPM9201L1ZK',
  apiUrl: (process.env.EXPO_PUBLIC_API_URL || resolveDefaultApiUrl()).replace(/\/+$/, ''),
  requestTimeoutMs: 15000,
};
