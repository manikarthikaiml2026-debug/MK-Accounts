import AsyncStorage from '@react-native-async-storage/async-storage';
import { billsApi } from '../api/billsApi';

const QUEUE_KEY = 'accounts_offline_bill_queue';

export interface OfflineBillPayload {
  clientRequestId: string;
  queuedAt: string;
  billNumber?: string;
  billDate: string;
  customerId: string;
  customerName: string;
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
}

export const offlineQueue = {
  async list(): Promise<OfflineBillPayload[]> {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    try {
      return JSON.parse(raw) as OfflineBillPayload[];
    } catch {
      return [];
    }
  },

  async enqueue(item: OfflineBillPayload): Promise<void> {
    const current = await this.list();
    if (current.some((c) => c.clientRequestId === item.clientRequestId)) return;
    current.push(item);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(current));
  },

  async remove(clientRequestId: string): Promise<void> {
    const current = await this.list();
    const next = current.filter((c) => c.clientRequestId !== clientRequestId);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  },

  /**
   * Safely syncs queued offline bills to MongoDB using idempotent clientRequestId.
   */
  async syncAll(): Promise<{ synced: number; failed: number }> {
    const items = await this.list();
    let synced = 0;
    let failed = 0;

    for (const item of items) {
      try {
        await billsApi.create({
          billNumber: item.billNumber,
          billDate: item.billDate,
          customerId: item.customerId,
          vehicleNumber: item.vehicleNumber,
          driverName: item.driverName,
          driverMobile: item.driverMobile,
          items: item.items,
          remarks: item.remarks,
          status: item.status || 'draft',
          clientRequestId: item.clientRequestId,
        });
        await this.remove(item.clientRequestId);
        synced++;
      } catch {
        failed++;
      }
    }
    return { synced, failed };
  },
};
