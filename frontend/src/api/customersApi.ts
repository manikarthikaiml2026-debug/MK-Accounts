import { apiClient } from './client';
import type {
  ApiResponse,
  CustomerLedgerResponse,
  CustomerRecord,
  PaymentMethod,
  PaymentRecord,
} from '../types/api';

export const customersApi = {
  async list(search?: string): Promise<CustomerRecord[]> {
    const res = await apiClient.get<ApiResponse<CustomerRecord[]>>('/customers', {
      params: search ? { search } : undefined,
    });
    return res.data.data;
  },

  async create(payload: {
    name: string;
    code?: string;
    phone?: string;
    address?: string;
    gstin?: string;
    openingBalancePaise?: number;
    openingBalanceDate?: string;
    defaultDeductionPercent?: number;
    notes?: string;
  }): Promise<CustomerRecord> {
    const res = await apiClient.post<ApiResponse<CustomerRecord>>('/customers', payload);
    return res.data.data;
  },

  async update(id: string, payload: Partial<CustomerRecord>): Promise<CustomerRecord> {
    const res = await apiClient.put<ApiResponse<CustomerRecord>>(`/customers/${id}`, payload);
    return res.data.data;
  },

  async getLedger(id: string, params?: { from?: string; to?: string }): Promise<CustomerLedgerResponse> {
    const res = await apiClient.get<ApiResponse<CustomerLedgerResponse>>(`/customers/${id}/ledger`, {
      params,
    });
    return res.data.data;
  },

  async addAdjustment(
    id: string,
    payload: {
      entryType: 'interest' | 'adjustment';
      direction: 'debit' | 'credit';
      amountPaise: number;
      entryDate: string;
      description: string;
      reason: string;
      billId?: string;
    }
  ): Promise<{ currentBalancePaise: number }> {
    const res = await apiClient.post<ApiResponse<{ currentBalancePaise: number }>>(
      `/customers/${id}/ledger/adjustment`,
      payload
    );
    return res.data.data;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/customers/${id}`);
  },
};

export const paymentsApi = {
  async list(params?: { customerId?: string; method?: PaymentMethod }): Promise<PaymentRecord[]> {
    const res = await apiClient.get<ApiResponse<PaymentRecord[]>>('/payments', { params });
    return res.data.data;
  },

  async create(payload: {
    customerId: string;
    billId?: string;
    paymentDate: string;
    amountPaise: number;
    method: PaymentMethod;
    referenceNumber?: string;
    description?: string;
    clientRequestId?: string;
  }): Promise<PaymentRecord> {
    const res = await apiClient.post<ApiResponse<PaymentRecord>>('/payments', payload);
    return res.data.data;
  },

  async remove(id: string, reason?: string): Promise<void> {
    await apiClient.delete(`/payments/${id}`, { data: { reason } });
  },
};
