import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { AuthUser, CustomerRecord } from '../types/api';

const KEYS = {
  authToken: 'accounts_jwt_token',
  themeMode: 'accounts_theme_mode',
  customApiUrl: 'accounts_custom_api_url',
  cachedUser: 'accounts_cached_user',
  cachedCustomers: 'accounts_cached_customers',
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

export const userCache = {
  get: async (): Promise<AuthUser | null> => {
    const raw = await AsyncStorage.getItem(KEYS.cachedUser);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  },
  set: (user: AuthUser) => AsyncStorage.setItem(KEYS.cachedUser, JSON.stringify(user)),
  clear: () => AsyncStorage.removeItem(KEYS.cachedUser),
};

let memCustomers: CustomerRecord[] | null = null;
let memCustomersFetchedAt = 0;

export const customerCache = {
  getSync(): CustomerRecord[] {
    return memCustomers ?? [];
  },
  isFresh(ttlMs = 30_000): boolean {
    return memCustomers !== null && Date.now() - memCustomersFetchedAt < ttlMs;
  },
  async get(): Promise<CustomerRecord[]> {
    if (memCustomers) return memCustomers;
    const raw = await AsyncStorage.getItem(KEYS.cachedCustomers);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as CustomerRecord[];
      memCustomers = parsed;
      return parsed;
    } catch {
      return [];
    }
  },
  async set(customers: CustomerRecord[]): Promise<void> {
    memCustomers = customers;
    memCustomersFetchedAt = Date.now();
    await AsyncStorage.setItem(KEYS.cachedCustomers, JSON.stringify(customers));
  },
  clear: async () => {
    memCustomers = null;
    memCustomersFetchedAt = 0;
    await AsyncStorage.removeItem(KEYS.cachedCustomers);
  },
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
