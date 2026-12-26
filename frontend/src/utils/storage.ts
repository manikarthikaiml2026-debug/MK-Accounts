import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const KEYS = {
  authToken: 'accounts_jwt_token',
  themeMode: 'accounts_theme_mode',
  customApiUrl: 'accounts_custom_api_url',
};

async function setSecure(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getSecure(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function deleteSecure(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const tokenStorage = {
  get: () => getSecure(KEYS.authToken),
  set: (token: string) => setSecure(KEYS.authToken, token),
  clear: () => deleteSecure(KEYS.authToken),
};

export const themeStorage = {
  get: async (): Promise<'light' | 'dark' | null> => {
    const val = await AsyncStorage.getItem(KEYS.themeMode);
    return val === 'dark' || val === 'light' ? val : null;
  },
  set: (mode: 'light' | 'dark') => AsyncStorage.setItem(KEYS.themeMode, mode),
};

export const apiUrlStorage = {
  get: () => AsyncStorage.getItem(KEYS.customApiUrl),
  set: (url: string) => AsyncStorage.setItem(KEYS.customApiUrl, url),
  clear: () => AsyncStorage.removeItem(KEYS.customApiUrl),
};
