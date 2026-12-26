import { apiClient } from './client';
import type { ApiResponse, DashboardSummary, DateRangePreset } from '../types/api';

export const dashboardApi = {
  async getSummary(params: {
    range: DateRangePreset;
    from?: string;
    to?: string;
  }): Promise<DashboardSummary> {
    const res = await apiClient.get<ApiResponse<DashboardSummary>>('/dashboard', { params });
    return res.data.data;
  },
};
