import { apiClient } from './client';
import type { ApiResponse, DateRangePreset, ExpenseCategory, ExpenseRecord, ReportSummaryResponse } from '../types/api';

export interface ExpenseReportResponse {
  range: { preset: DateRangePreset; label: string; start: string; end: string };
  grandTotalPaise: number;
  byCategory: Array<{ category: ExpenseCategory; totalAmountPaise: number; count: number }>;
  expenses: ExpenseRecord[];
}

export const reportsApi = {
  async getExpenses(params?: { range?: DateRangePreset; from?: string; to?: string }): Promise<ExpenseReportResponse> {
    const res = await apiClient.get<ApiResponse<ExpenseReportResponse>>('/reports/expenses', {
      params,
    });
    return res.data.data;
  },

  async getSummary(params: {
    period: 'daily' | 'monthly' | 'yearly';
    year?: number;
    month?: number;
    date?: string;
  }): Promise<ReportSummaryResponse> {
    const res = await apiClient.get<ApiResponse<ReportSummaryResponse>>('/reports/summary', {
      params,
    });
    return res.data.data;
  },

  async exportBackup(): Promise<Record<string, unknown>> {
    const res = await apiClient.get<ApiResponse<Record<string, unknown>>>('/reports/backup');
    return res.data.data;
  },

  async resetAllData(): Promise<{ message: string; deleted: Record<string, number> }> {
    const res = await apiClient.post<ApiResponse<{ message: string; deleted: Record<string, number> }>>(
      '/reports/reset-data',
      { confirmText: 'DELETE_ALL_DATA' }
    );
    return res.data.data;
  },
};
