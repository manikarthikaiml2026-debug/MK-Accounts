import { apiClient } from './client';
import type { ApiResponse, AppSettings, PublicSettings } from '../types/api';

export const settingsApi = {
  async getPublic(): Promise<PublicSettings> {
    const res = await apiClient.get<ApiResponse<PublicSettings>>('/settings/public');
    return res.data.data;
  },

  async get(): Promise<AppSettings> {
    const res = await apiClient.get<ApiResponse<AppSettings>>('/settings');
    return res.data.data;
  },

  async update(payload: Partial<AppSettings>): Promise<AppSettings> {
    const res = await apiClient.put<ApiResponse<AppSettings>>('/settings', payload);
    return res.data.data;
  },

  async health(): Promise<{ status: string; database: string; appName: string; businessName: string }> {
    const res = await apiClient.get<
      ApiResponse<{ status: string; database: string; appName: string; businessName: string }>
    >('/health');
    return res.data.data;
  },
};
