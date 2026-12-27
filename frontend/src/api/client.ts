import axios, { AxiosError } from 'axios';
import { APP_CONFIG } from '../config/appConfig';
import { apiUrlStorage, tokenStorage } from '../utils/storage';
import type { ApiResponse } from '../types/api';

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: () => void) {
  unauthorizedHandler = handler;
}

export const apiClient = axios.create({
  baseURL: APP_CONFIG.apiUrl,
  timeout: APP_CONFIG.requestTimeoutMs,
  headers: {
    'Content-Type': 'application/json',
  },
});

function isStaleOrLocalUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('localhost') ||
    lower.includes('127.0.0.1') ||
    lower.includes('10.0.2.2') ||
    lower.includes('192.168.') ||
    lower.includes('trycloudflare.com') ||
    lower.includes('lhr.life') ||
    lower.includes('loca.lt')
  );
}

export async function initializeApiBaseUrl(): Promise<string> {
  const saved = await apiUrlStorage.get();
  if (saved && isStaleOrLocalUrl(saved)) {
    await apiUrlStorage.clear();
    apiClient.defaults.baseURL = APP_CONFIG.apiUrl;
    return APP_CONFIG.apiUrl;
  }
  const baseUrl = (saved || APP_CONFIG.apiUrl).replace(/\/+$/, '');
  apiClient.defaults.baseURL = baseUrl;
  return baseUrl;
}

export async function setApiBaseUrl(url: string): Promise<string> {
  const normalized = url.trim().replace(/\/+$/, '');
  apiClient.defaults.baseURL = normalized;
  await apiUrlStorage.set(normalized);
  return normalized;
}

apiClient.interceptors.request.use(async (config) => {
  const token = await tokenStorage.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const config = error.config as (typeof error.config & { __retried?: boolean }) | undefined;
    const isGet = (config?.method || 'get').toLowerCase() === 'get';
    const isTransient =
      !error.response ||
      error.code === 'ECONNABORTED' ||
      error.response.status === 502 ||
      error.response.status === 503 ||
      error.response.status === 504;

    if (config && isGet && isTransient && !config.__retried) {
      config.__retried = true;
      await new Promise((r) => setTimeout(r, 800));
      return apiClient.request(config);
    }

    if (error.response?.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err: unknown): string {
  if (axios.isAxiosError<ApiResponse<unknown>>(err)) {
    if (err.response?.data?.error?.message) {
      return err.response.data.error.message;
    }
    if (err.code === 'ECONNABORTED') {
      return 'Connection timed out. Please check your internet and tap Retry.';
    }
    if (!err.response) {
      return 'Unable to reach server. Please check your internet connection and tap Retry.';
    }
  }
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Please try again.';
}
