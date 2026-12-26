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

export async function initializeApiBaseUrl(): Promise<string> {
  const saved = await apiUrlStorage.get();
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
  (error: AxiosError<ApiResponse<unknown>>) => {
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
      return 'Request timed out. Please check your server connection.';
    }
    if (!err.response) {
      return 'Cannot reach the server. Check the API URL in Settings and verify the backend is running.';
    }
  }
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Please try again.';
}
