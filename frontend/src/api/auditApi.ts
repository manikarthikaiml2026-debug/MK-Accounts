import { apiClient } from './client';
import type { ApiResponse, UserRole } from '../types/api';

export interface AuditLogEntry {
  id: string;
  entityType:
    | 'Bill'
    | 'Calculation'
    | 'Expense'
    | 'Payment'
    | 'Customer'
    | 'AccountLedger'
    | 'Settings'
    | 'User';
  entityId: string;
  action: 'create' | 'update' | 'finalize' | 'unlock' | 'delete' | 'payment' | 'adjust' | 'login';
  performedBy?: string;
  performedByName: string;
  reason?: string;
  beforeSnapshot?: Record<string, unknown> | null;
  afterSnapshot?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditUserSummary {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  role: UserRole;
  isActive: boolean;
}

export const auditApi = {
  async list(params?: {
    entityType?: string;
    performedBy?: string;
    search?: string;
    limit?: number;
  }): Promise<{ logs: AuditLogEntry[]; users: AuditUserSummary[] }> {
    const res = await apiClient.get<
      ApiResponse<{ logs: AuditLogEntry[]; users: AuditUserSummary[] }>
    >('/audit-logs', { params });
    return res.data.data;
  },
};
