import mongoose, { Types } from 'mongoose';
import {
  AccountLedger,
  Bill,
  Customer,
  Payment,
  type IAccountLedger,
  type LedgerEntryType,
} from '../models';
import type { AuthUser } from '../middleware/auth';
import { AppError } from '../utils/appError';

const ENTRY_TYPE_ORDER: Record<LedgerEntryType, number> = {
  opening: 0,
  bill: 1,
  payment: 2,
  interest: 3,
  adjustment: 4,
  reversal: 5,
};

function dayKey(date: Date): string {
  return new Date(date).toISOString().slice(0, 10);
}

/**
 * Sorts AccountLedger entries cleanly so that on the same calendar day:
 *   1. opening balance first
 *   2. each bill's complete bundle (bill -> its payment -> its interest -> its adjustment)
 *      in the order bills were created (prevents Bill #1's payment from jumping behind Bill #2!)
 *   3. any unlinked same-day entries last, chronologically
 */
function sortLedgerEntries<
  T extends {
    _id: { toString(): string };
    entryDate: Date;
    entryType: LedgerEntryType;
    billId?: Types.ObjectId | null;
    createdAt: Date;
  }
>(rawEntries: T[]): T[] {
  // Record the earliest timestamp for each bill bundle (preferring the 'bill' entry's createdAt)
  const billBundleTime = new Map<string, number>();
  for (const e of rawEntries) {
    if (!e.billId) continue;
    const idStr = e.billId.toString();
    const ts = new Date(e.createdAt).getTime();
    if (e.entryType === 'bill') {
      billBundleTime.set(idStr, ts);
    } else if (!billBundleTime.has(idStr)) {
      billBundleTime.set(idStr, ts);
    }
  }

  return [...rawEntries].sort((a, b) => {
    const dk = dayKey(a.entryDate).localeCompare(dayKey(b.entryDate));
    if (dk !== 0) return dk;

    const rankOf = (e: T) => (e.entryType === 'opening' ? 0 : e.billId ? 1 : 2);
    const rk = rankOf(a) - rankOf(b);
    if (rk !== 0) return rk;

    if (a.billId && b.billId) {
      const aBid = a.billId.toString();
      const bBid = b.billId.toString();
      if (aBid !== bBid) {
        const bt = (billBundleTime.get(aBid) ?? 0) - (billBundleTime.get(bBid) ?? 0);
        if (bt !== 0) return bt;
        return aBid.localeCompare(bBid);
      }
      // Same bill bundle: bill -> payment -> interest -> adjustment
      const tk = (ENTRY_TYPE_ORDER[a.entryType] ?? 9) - (ENTRY_TYPE_ORDER[b.entryType] ?? 9);
      if (tk !== 0) return tk;
    }

    const ck = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (ck !== 0) return ck;
    return a._id.toString().localeCompare(b._id.toString());
  });
}

/**
 * Computes running customer balances cleanly from AccountLedger chronological entries.
 * Always keeps Customer.currentBalancePaise in exact sync with the last ledger entry.
 */
export async function rebuildCustomerLedger(
  customerId: string | Types.ObjectId,
  session?: mongoose.ClientSession | null
): Promise<number> {
  const cId = typeof customerId === 'string' ? new Types.ObjectId(customerId) : customerId;
  const customer = await Customer.findById(cId).session(session ?? null);
  if (!customer) {
    throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
  }

  const rawEntries = await AccountLedger.find({ customerId: cId }).session(session ?? null);
  const entries = sortLedgerEntries(rawEntries);

  // Start from customer opening balance (unless an explicit 'opening' entry exists)
  const hasOpeningEntry = entries.some((e) => e.entryType === 'opening' && !e.isReversal);
  let runningBalance = hasOpeningEntry ? 0 : customer.openingBalancePaise;

  const bulkOps: mongoose.AnyBulkWriteOperation<IAccountLedger>[] = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    runningBalance = runningBalance + entry.debitPaise - entry.creditPaise;
    const expectedSeq = i + 1;
    if (entry.balanceAfterPaise !== runningBalance || entry.sequence !== expectedSeq) {
      bulkOps.push({
        updateOne: {
          filter: { _id: entry._id },
          update: {
            $set: {
              balanceAfterPaise: runningBalance,
              sequence: expectedSeq,
            },
          },
        },
      });
    }
  }

  if (bulkOps.length > 0) {
    await AccountLedger.bulkWrite(bulkOps, { session: session ?? undefined });
  }

  customer.currentBalancePaise = runningBalance;
  await customer.save({ session: session ?? undefined });

  await syncCustomerBillStatuses(cId, session);

  return runningBalance;
}

/**
 * Upserts the single non-reversal ledger entry for a finalized Bill.
 * Prevents duplicate bill postings even when a finalized bill is edited and recalculated.
 */
export async function upsertBillLedgerEntry(params: {
  billId: Types.ObjectId;
  customerId: Types.ObjectId;
  previousCustomerId?: Types.ObjectId;
  billNumber: string;
  entryDate: Date;
  amountPaise: number;
  actor?: AuthUser;
  session?: mongoose.ClientSession | null;
}): Promise<void> {
  const { billId, customerId, previousCustomerId, billNumber, entryDate, amountPaise, actor, session } =
    params;

  const existing = await AccountLedger.findOne({
    billId,
    entryType: 'bill',
    isReversal: false,
  }).session(session ?? null);

  const debitPaise = amountPaise >= 0 ? amountPaise : 0;
  const creditPaise = amountPaise < 0 ? Math.abs(amountPaise) : 0;

  if (existing) {
    existing.customerId = customerId;
    existing.entryDate = entryDate;
    existing.description = `Bill #${billNumber}`;
    existing.debitPaise = debitPaise;
    existing.creditPaise = creditPaise;
    existing.createdBy = actor ? new Types.ObjectId(actor.id) : existing.createdBy;
    await existing.save({ session: session ?? undefined });
  } else {
    const count = await AccountLedger.countDocuments({ customerId }).session(session ?? null);
    await AccountLedger.create(
      [
        {
          customerId,
          entryDate,
          entryType: 'bill' as LedgerEntryType,
          billId,
          description: `Bill #${billNumber}`,
          debitPaise,
          creditPaise,
          balanceAfterPaise: 0, // Rebuilt immediately below
          sequence: count + 1,
          isReversal: false,
          createdBy: actor ? new Types.ObjectId(actor.id) : undefined,
        },
      ],
      { session: session ?? undefined }
    );
  }

  if (previousCustomerId && previousCustomerId.toString() !== customerId.toString()) {
    await rebuildCustomerLedger(previousCustomerId, session);
  }
  await rebuildCustomerLedger(customerId, session);
}

/**
 * Removes the ledger posting for a cancelled bill and rebuilds customer balance.
 */
export async function removeBillLedgerEntry(
  billId: Types.ObjectId,
  customerId: Types.ObjectId,
  session?: mongoose.ClientSession | null
): Promise<void> {
  await AccountLedger.deleteMany({ billId, entryType: 'bill', isReversal: false }).session(
    session ?? null
  );
  await rebuildCustomerLedger(customerId, session);
}

/**
 * Fetches the opening balance before a specific bill/date for a customer.
 */
export async function getCustomerBalanceBeforeBill(params: {
  customerId: Types.ObjectId;
  billId?: Types.ObjectId;
  billDate: Date;
}): Promise<{
  openingBalancePaise: number;
  billAmountPaise: number;
  interestAndAdjustmentsPaise: number;
  paymentsReceivedPaise: number;
  closingBalancePaise: number;
}> {
  const { customerId, billId, billDate } = params;
  const customer = await Customer.findById(customerId).lean();
  if (!customer) {
    throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
  }

  const rawEntries = await AccountLedger.find({ customerId }).lean();
  const entries = sortLedgerEntries(rawEntries);

  const hasOpeningEntry = entries.some((e) => e.entryType === 'opening' && !e.isReversal);
  let openingBalancePaise = hasOpeningEntry ? 0 : customer.openingBalancePaise;
  let billAmountPaise = 0;
  let interestAndAdjustmentsPaise = 0;
  let paymentsReceivedPaise = 0;

  const targetBillIdStr = billId ? billId.toString() : null;
  const targetDay = dayKey(billDate);

  // Locate target bill entry if it already exists in ledger
  const billIdx = targetBillIdStr
    ? entries.findIndex(
        (e) => e.billId && e.billId.toString() === targetBillIdStr && e.entryType === 'bill'
      )
    : -1;

  if (billIdx >= 0) {
    // Everything strictly before this bill's ledger row (excluding entries tied to this bill) = Previous Balance
    const finalizedBillIds = new Set(
      entries
        .filter((e) => e.entryType === 'bill' && e.billId)
        .map((e) => e.billId!.toString())
    );
    const otherOrphanBillIds = new Set<string>();

    for (let i = 0; i < billIdx; i++) {
      const e = entries[i];
      const entryBillIdStr = e.billId ? e.billId.toString() : null;
      if (targetBillIdStr && entryBillIdStr === targetBillIdStr) {
        if (e.entryType === 'payment') {
          paymentsReceivedPaise += e.creditPaise - e.debitPaise;
        } else if (e.entryType === 'interest' || e.entryType === 'adjustment') {
          interestAndAdjustmentsPaise += e.debitPaise - e.creditPaise;
        }
        continue;
      }
      if (entryBillIdStr && !finalizedBillIds.has(entryBillIdStr)) {
        otherOrphanBillIds.add(entryBillIdStr);
      }
      openingBalancePaise += e.debitPaise - e.creditPaise;
    }

    if (otherOrphanBillIds.size > 0) {
      const orphanBills = await Bill.find({
        _id: { $in: Array.from(otherOrphanBillIds).map((id) => new Types.ObjectId(id)) },
        status: { $ne: 'cancelled' },
      })
        .select('finalTransactionAmountPaise')
        .lean();
      for (const ob of orphanBills) {
        openingBalancePaise += ob.finalTransactionAmountPaise;
      }
    }

    billAmountPaise = entries[billIdx].debitPaise - entries[billIdx].creditPaise;

    // Determine if this bill is the last finalized bill on targetDay so unlinked same-day
    // ledger payments/interest are attached cleanly ONCE and never double-counted across two bills.
    const isLastBillOnTargetDay = !entries.slice(billIdx + 1).some(
      (e) => e.entryType === 'bill' && e.billId && dayKey(e.entryDate) === targetDay
    );

    // Payments & interest/adjustments strictly tied to this bill (or unlinked same-day entries
    // ONLY on the last bill of that day) so two bills for the SAME customer on the same day
    // never double-count each other's payments or adjustments.
    for (let i = billIdx + 1; i < entries.length; i++) {
      const e = entries[i];
      const entryBillIdStr = e.billId ? e.billId.toString() : null;
      const linkedToThisBill = Boolean(targetBillIdStr && entryBillIdStr === targetBillIdStr);
      const unlinkedSameDay =
        isLastBillOnTargetDay && !entryBillIdStr && dayKey(e.entryDate) === targetDay;

      if (e.entryType === 'payment' && (linkedToThisBill || unlinkedSameDay)) {
        paymentsReceivedPaise += e.creditPaise - e.debitPaise;
      } else if ((e.entryType === 'interest' || e.entryType === 'adjustment') && (linkedToThisBill || unlinkedSameDay)) {
        interestAndAdjustmentsPaise += e.debitPaise - e.creditPaise;
      }
    }
  } else {
    // Bill not yet finalized in ledger: separate out any payments & interest already entered for this bill.
    // Also guard against ANY older orphaned bill that has a payment in ledger before its own bill entry was finalized!
    const otherBillIdsWithOrphanPayment = new Set<string>();
    const finalizedBillIds = new Set(
      entries
        .filter((e) => e.entryType === 'bill' && e.billId)
        .map((e) => e.billId!.toString())
    );

    for (const e of entries) {
      const entryBillIdStr = e.billId ? e.billId.toString() : null;
      const linkedToThisBill = Boolean(targetBillIdStr && entryBillIdStr === targetBillIdStr);
      const unlinkedSameDay = !entryBillIdStr && dayKey(e.entryDate) === targetDay;

      if (e.entryType === 'payment' && linkedToThisBill) {
        paymentsReceivedPaise += e.creditPaise - e.debitPaise;
      } else if ((e.entryType === 'interest' || e.entryType === 'adjustment') && (linkedToThisBill || unlinkedSameDay)) {
        interestAndAdjustmentsPaise += e.debitPaise - e.creditPaise;
      } else if (dayKey(e.entryDate) <= targetDay) {
        if (entryBillIdStr && entryBillIdStr !== targetBillIdStr && !finalizedBillIds.has(entryBillIdStr)) {
          otherBillIdsWithOrphanPayment.add(entryBillIdStr);
        }
        openingBalancePaise += e.debitPaise - e.creditPaise;
      }
    }

    // Add missing bill amounts for any earlier bill that had a payment posted without its bill ledger row
    if (otherBillIdsWithOrphanPayment.size > 0) {
      const orphanBills = await Bill.find({
        _id: { $in: Array.from(otherBillIdsWithOrphanPayment).map((id) => new Types.ObjectId(id)) },
        status: { $ne: 'cancelled' },
      })
        .select('finalTransactionAmountPaise')
        .lean();
      for (const ob of orphanBills) {
        openingBalancePaise += ob.finalTransactionAmountPaise;
      }
    }

    if (billId) {
      const bill = await Bill.findById(billId).lean();
      if (bill) {
        billAmountPaise = bill.finalTransactionAmountPaise;
      }
    }
  }

  const closingBalancePaise =
    openingBalancePaise + billAmountPaise + interestAndAdjustmentsPaise - paymentsReceivedPaise;

  return {
    openingBalancePaise,
    billAmountPaise,
    interestAndAdjustmentsPaise,
    paymentsReceivedPaise,
    closingBalancePaise,
  };
}

/**
 * Allocates all customer payments across their bills in chronological FIFO order:
 * Example: Bill #1 (₹26L) + Bill #2 (₹26L) = ₹52L, Customer Paid = ₹48L
 *   -> Bill #1: paidAmountPaise = ₹26L ('paid')
 *   -> Bill #2: paidAmountPaise = ₹22L ('partial', remaining balance ₹4L)
 */
export async function syncCustomerBillStatuses(
  customerId: string | Types.ObjectId,
  session?: mongoose.ClientSession | null
): Promise<void> {
  const cId = typeof customerId === 'string' ? new Types.ObjectId(customerId) : customerId;
  const customer = await Customer.findById(cId).session(session ?? null).lean();
  if (!customer) return;

  const [payAgg, bills] = await Promise.all([
    Payment.aggregate([
      { $match: { customerId: cId } },
      { $group: { _id: null, total: { $sum: '$amountPaise' } } },
    ]).session(session ?? null),
    Bill.find({ customerId: cId, status: { $ne: 'cancelled' } })
      .sort({ billDate: 1, createdAt: 1, _id: 1 })
      .session(session ?? null)
      .lean(),
  ]);

  const totalPaymentsPaise = payAgg[0]?.total ?? 0;
  // Positive opening balance is settled first; negative opening balance (advance) adds credit
  let remainingCredit = Math.max(0, totalPaymentsPaise - (customer.openingBalancePaise || 0));

  const bulkOps: mongoose.AnyBulkWriteOperation<any>[] = [];
  for (const b of bills) {
    const due = Math.max(0, b.finalTransactionAmountPaise || 0);
    const allocated = due > 0 ? Math.min(remainingCredit, due) : 0;
    remainingCredit = Math.max(0, remainingCredit - allocated);

    const nextStatus =
      due <= 0
        ? 'unpaid'
        : allocated >= due
        ? 'paid'
        : allocated > 0
        ? 'partial'
        : 'unpaid';

    if (b.paidAmountPaise !== allocated || b.paymentStatus !== nextStatus) {
      bulkOps.push({
        updateOne: {
          filter: { _id: b._id },
          update: { $set: { paidAmountPaise: allocated, paymentStatus: nextStatus } },
        },
      });
    }
  }

  if (bulkOps.length > 0) {
    await Bill.bulkWrite(bulkOps, { session: session ?? undefined });
  }
}

/**
 * Recomputes Bill.paidAmountPaise and Bill.paymentStatus via customer FIFO allocation.
 */
export async function syncBillPaymentStatus(billId?: Types.ObjectId | null): Promise<void> {
  if (!billId) return;
  const bill = await Bill.findById(billId).select('customerId').lean();
  if (!bill) return;
  await syncCustomerBillStatuses(bill.customerId);
}

/**
 * Helper to execute an async operation inside a MongoDB transaction when replica sets are available,
 * and gracefully fall back on standalone local mongod instances that reject transactions.
 */
export async function runWithOptionalTransaction<T>(
  work: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  const topologyType = (
    mongoose.connection.getClient() as unknown as {
      topology?: { description?: { type?: string } };
    }
  )?.topology?.description?.type;

  const supportsTransactions =
    topologyType === 'ReplicaSetWithPrimary' || topologyType === 'Sharded';

  if (!supportsTransactions) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
