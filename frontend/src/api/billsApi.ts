import { apiClient } from './client';
import type {
  ApiResponse,
  BillRecord,
  ExpenseCategory,
  ExpenseTreatment,
  FullTransactionPayload,
  RoundingMode,
} from '../types/api';
import { billSessionCache } from '../utils/billSessionCache';

export interface BillListResponse {
  items: BillRecord[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

function cacheAndReturn(payload: FullTransactionPayload): FullTransactionPayload {
  billSessionCache.set(payload);
  return payload;
}

export const billsApi = {
  async nextNumber(): Promise<string> {
    const res = await apiClient.get<ApiResponse<{ billNumber: string }>>('/bills/next-number');
    return res.data.data.billNumber;
  },

  async list(params?: {
    search?: string;
    customerId?: string;
    status?: string;
    paymentStatus?: string;
    from?: string;
    to?: string;
    month?: number;
    year?: number;
    page?: number;
    limit?: number;
  }): Promise<BillListResponse> {
    const cleanParams: Record<string, string | number> = {};
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          cleanParams[k] = v;
        }
      });
    }
    const res = await apiClient.get<ApiResponse<BillListResponse>>('/bills', {
      params: cleanParams,
    });
    return res.data.data;
  },

  async getById(id: string): Promise<FullTransactionPayload> {
    const res = await apiClient.get<ApiResponse<FullTransactionPayload>>(`/bills/${id}`);
    return cacheAndReturn(res.data.data);
  },

  async create(payload: {
    billNumber?: string;
    billDate: string;
    customerId: string;
    vehicleNumber: string;
    driverName?: string;
    driverMobile?: string;
    items: Array<{
      particulars: string;
      count?: string;
      boxes: number;
      boxWeight?: number | null;
      totalWeight?: number | null;
    }>;
    remarks?: string;
    status?: 'draft' | 'page1_saved';
    clientRequestId?: string;
  }): Promise<FullTransactionPayload> {
    const res = await apiClient.post<ApiResponse<FullTransactionPayload>>('/bills', payload);
    return cacheAndReturn(res.data.data);
  },

  async update(
    id: string,
    payload: {
      billNumber?: string;
      billDate?: string;
      customerId?: string;
      vehicleNumber?: string;
      driverName?: string;
      driverMobile?: string;
      items?: Array<{
        particulars: string;
        count?: string;
        boxes: number;
        boxWeight?: number | null;
        totalWeight?: number | null;
      }>;
      remarks?: string;
      status?: 'draft' | 'page1_saved';
      reason?: string;
    }
  ): Promise<FullTransactionPayload> {
    const res = await apiClient.put<ApiResponse<FullTransactionPayload>>(`/bills/${id}`, payload);
    return cacheAndReturn(res.data.data);
  },

  async saveCalculation(
    id: string,
    payload: {
      defaultDeductionPercent: number;
      weightPrecision: number;
      weightRoundingMode: RoundingMode;
      amountRoundingMode: RoundingMode;
      reason?: string;
      rows: Array<{
        billItemId?: string;
        particulars: string;
        grossWeight: number;
        deductionPercent: number;
        manualNetWeight?: number | null;
        adjustmentNote?: string;
        ratePaise: number;
        manualAmountPaise?: number | null;
      }>;
    }
  ): Promise<FullTransactionPayload> {
    const res = await apiClient.put<ApiResponse<FullTransactionPayload>>(
      `/bills/${id}/calculation`,
      payload
    );
    return cacheAndReturn(res.data.data);
  },

  async saveExpenses(
    id: string,
    payload: {
      expenseTreatment: ExpenseTreatment;
      farmerCuttingPaise?: number;
      reason?: string;
      expenses: Array<{
        category: ExpenseCategory;
        name: string;
        quantity?: number | null;
        ratePaise?: number | null;
        amountPaise?: number | null;
        description?: string;
        isFixed?: boolean;
      }>;
    }
  ): Promise<FullTransactionPayload> {
    const res = await apiClient.put<ApiResponse<FullTransactionPayload>>(
      `/bills/${id}/expenses`,
      payload
    );
    return cacheAndReturn(res.data.data);
  },

  async finalize(id: string, lock = false): Promise<FullTransactionPayload> {
    const res = await apiClient.post<ApiResponse<FullTransactionPayload>>(
      `/bills/${id}/finalize`,
      { lock }
    );
    return cacheAndReturn(res.data.data);
  },

  async toggleLock(id: string, locked: boolean, reason?: string): Promise<FullTransactionPayload> {
    const res = await apiClient.post<ApiResponse<FullTransactionPayload>>(`/bills/${id}/lock`, {
      locked,
      reason,
    });
    return cacheAndReturn(res.data.data);
  },

  async duplicate(id: string): Promise<FullTransactionPayload> {
    const res = await apiClient.post<ApiResponse<FullTransactionPayload>>(`/bills/${id}/duplicate`);
    return cacheAndReturn(res.data.data);
  },

  async deleteOrCancel(id: string, reason?: string): Promise<void> {
    await apiClient.delete(`/bills/${id}`, { data: { reason } });
    billSessionCache.invalidate(id);
  },
};
