import axios, { AxiosError, type AxiosResponse } from 'axios';
import { Platform } from 'react-native';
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

/**
 * Fallback using React Native's native fetch() when Axios XHR hits a stale
 * OkHttp socket / ERR_NETWORK on mobile data (Jio/Airtel + Vercel Edge).
 */
async function retryWithNativeFetch(
  config: NonNullable<AxiosError['config']>
): Promise<AxiosResponse> {
  const base = (config.baseURL || apiClient.defaults.baseURL || APP_CONFIG.apiUrl).replace(/\/+$/, '');
  const rel = (config.url || '').startsWith('http')
    ? config.url || ''
    : `${base}${(config.url || '').startsWith('/') ? '' : '/'}${config.url || ''}`;

  let fullUrl = rel;
  if (config.params && typeof config.params === 'object') {
    const qs = Object.entries(config.params as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');
    if (qs) fullUrl += `${fullUrl.includes('?') ? '&' : '?'}${qs}`;
  }

  const token = await tokenStorage.get();
  const method = (config.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const body =
    method === 'GET' || method === 'HEAD' || config.data === undefined
      ? undefined
      : typeof config.data === 'string'
      ? config.data
      : JSON.stringify(config.data);

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 25000) : null;
  try {
    const res = await fetch(fullUrl, {
      method,
      headers,
      body,
      ...(controller ? { signal: controller.signal } : {}),
    });
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      // Leave raw text
    }

    const axiosLike: AxiosResponse = {
      data: parsed,
      status: res.status,
      statusText: res.statusText,
      headers: {},
      config: config as AxiosResponse['config'],
    };

    if (res.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    if (!res.ok) {
      throw new AxiosError(
        `Request failed with status code ${res.status}`,
        res.status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST',
        config as AxiosResponse['config'],
        null,
        axiosLike
      );
    }
    return axiosLike;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const config = error.config as (typeof error.config & { __retryCount?: number }) | undefined;
    const method = (config?.method || 'get').toLowerCase();
    const hasIdempotencyKey =
      typeof config?.data === 'string'
        ? config.data.includes('clientRequestId')
        : Boolean(
            config?.data &&
              typeof config.data === 'object' &&
              'clientRequestId' in (config.data as Record<string, unknown>)
          );
    const isSafeToRetry =
      method === 'get' ||
      method === 'put' ||
      method === 'head' ||
      method === 'delete' ||
      (method === 'post' && hasIdempotencyKey);

    const isTransient =
      !error.response ||
      error.code === 'ECONNABORTED' ||
      error.code === 'ERR_NETWORK' ||
      error.response.status === 502 ||
      error.response.status === 503 ||
      error.response.status === 504;

    if (config && isSafeToRetry && isTransient) {
      const retryCount = config.__retryCount || 0;
      if (retryCount < 2) {
        config.__retryCount = retryCount + 1;
        await new Promise((r) => setTimeout(r, retryCount === 0 ? 500 : 1200));

        // On native Android/iOS, switch to native fetch() on retry to bypass stuck Axios/XHR sockets
        if (Platform.OS !== 'web' && !error.response) {
          return retryWithNativeFetch(config);
        }
        return apiClient.request(config);
      }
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
      const detail = err.code ? ` (${err.code})` : '';
      return `Unable to reach server${detail}. Please check your internet connection and tap Retry.`;
    }
  }
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Please try again.';
}
