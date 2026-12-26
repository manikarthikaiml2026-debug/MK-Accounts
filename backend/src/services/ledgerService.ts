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

  const entries = await AccountLedger.find({ customerId: cId })
    .sort({ entryDate: 1, sequence: 1, createdAt: 1, _id: 1 })
    .session(session ?? null);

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

  const entries = await AccountLedger.find({ customerId })
    .sort({ entryDate: 1, sequence: 1, createdAt: 1, _id: 1 })
    .lean();

  const hasOpeningEntry = entries.some((e) => e.entryType === 'opening' && !e.isReversal);
  let openingBalancePaise = hasOpeningEntry ? 0 : customer.openingBalancePaise;
  let billAmountPaise = 0;
  let interestAndAdjustmentsPaise = 0;
  let paymentsReceivedPaise = 0;

  // Locate target bill entry if it already exists in ledger
  const billIdx = billId
    ? entries.findIndex((e) => e.billId && e.billId.toString() === billId.toString() && e.entryType === 'bill')
    : -1;

  if (billIdx >= 0) {
    // Everything strictly before this bill's ledger row = Previous Balance
    for (let i = 0; i < billIdx; i++) {
      openingBalancePaise += entries[i].debitPaise - entries[i].creditPaise;
    }
    billAmountPaise = entries[billIdx].debitPaise - entries[billIdx].creditPaise;

    // Payments & interest/adjustments on the same day or after up to end of that bill date
    const billDayEnd = new Date(billDate);
    billDayEnd.setHours(23, 59, 59, 999);
    for (let i = billIdx + 1; i < entries.length; i++) {
      const e = entries[i];
      if (e.entryType === 'payment' && e.entryDate <= billDayEnd) {
        paymentsReceivedPaise += e.creditPaise - e.debitPaise;
      } else if ((e.entryType === 'interest' || e.entryType === 'adjustment') && e.entryDate <= billDayEnd) {
        interestAndAdjustmentsPaise += e.debitPaise - e.creditPaise;
      } else {
        break;
      }
    }
  } else {
    // Bill not yet posted: current closing balance is the opening balance for this bill
    openingBalancePaise = customer.currentBalancePaise;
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
 * Recomputes Bill.paidAmountPaise and Bill.paymentStatus from all Payments linked to that bill.
 */
export async function syncBillPaymentStatus(billId?: Types.ObjectId | null): Promise<void> {
  if (!billId) return;
  const bill = await Bill.findById(billId);
  if (!bill) return;

  const agg = await Payment.aggregate([
    { $match: { billId: bill._id } },
    { $group: { _id: null, total: { $sum: '$amountPaise' } } },
  ]);
  const paid = agg[0]?.total ?? 0;
  bill.paidAmountPaise = paid;

  if (paid <= 0) {
    bill.paymentStatus = 'unpaid';
  } else if (paid >= bill.finalTransactionAmountPaise && bill.finalTransactionAmountPaise > 0) {
    bill.paymentStatus = 'paid';
  } else {
    bill.paymentStatus = 'partial';
  }

  await bill.save();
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
