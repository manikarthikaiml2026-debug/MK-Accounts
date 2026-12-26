import type { FullTransactionPayload } from '../types/api';

/**
 * In-memory cache of the latest authoritative FullTransactionPayload returned by the backend.
 * Eliminates redundant Atlas round-trips and loading spinners when stepping between:
 * Step 1 (Bill) -> Step 2 (Calc) -> Step 3 (Expenses) -> Step 4 (Summary & Share).
 */
const cache = new Map<string, FullTransactionPayload>();

export const billSessionCache = {
  get(billId?: string): FullTransactionPayload | null {
    if (!billId) return null;
    return cache.get(billId) ?? null;
  },

  set(payload: FullTransactionPayload): void {
    if (payload?.bill?._id) {
      cache.set(payload.bill._id, payload);
    }
  },

  invalidate(billId?: string): void {
    if (billId) cache.delete(billId);
    else cache.clear();
  },
};
