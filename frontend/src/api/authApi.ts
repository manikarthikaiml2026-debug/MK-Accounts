import { apiClient } from './client';
import type { ApiResponse, AuthUser, UserRole } from '../types/api';

export interface AuthPayload {
  token: string;
  user: AuthUser;
}

export interface ManagedUser {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt?: string;
  createdAt?: string;
}

export const authApi = {
  async status(): Promise<{ needsSetup: boolean }> {
    const res = await apiClient.get<ApiResponse<{ needsSetup: boolean }>>('/auth/status');
    return res.data.data;
  },

  async setup(payload: {
    name: string;
    email?: string;
    phone?: string;
    password: string;
  }): Promise<AuthPayload> {
    const res = await apiClient.post<ApiResponse<AuthPayload>>('/auth/setup', payload);
    return res.data.data;
  },

  async login(payload: { identifier: string; password: string }): Promise<AuthPayload> {
    const res = await apiClient.post<ApiResponse<AuthPayload>>('/auth/login', payload);
    return res.data.data;
  },

  async me(): Promise<{ user: AuthUser }> {
    const res = await apiClient.get<ApiResponse<{ user: AuthUser }>>('/auth/me');
    return res.data.data;
  },

  async register(payload: {
    name: string;
    email?: string;
    phone?: string;
    password: string;
    role?: UserRole;
  }): Promise<{ user: AuthUser }> {
    const res = await apiClient.post<ApiResponse<{ user: AuthUser }>>('/auth/register', payload);
    return res.data.data;
  },

  async listUsers(): Promise<ManagedUser[]> {
    const res = await apiClient.get<ApiResponse<{ users: ManagedUser[] }>>('/auth/users');
    return res.data.data.users;
  },

  async forceSignOutUser(id: string): Promise<void> {
    await apiClient.post(`/auth/users/${id}/signout`);
  },

  async deleteUser(id: string): Promise<void> {
    await apiClient.delete(`/auth/users/${id}`);
  },
};
