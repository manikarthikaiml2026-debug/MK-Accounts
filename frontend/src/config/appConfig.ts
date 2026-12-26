import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Single source of truth for configurable app defaults.
 * On web, when hosted on a public tunnel/domain (not localhost:8081),
 * automatically call `${window.location.origin}/api` so UI and API share one URL.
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
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:5000/api';
  }
  return 'http://localhost:5000/api';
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
