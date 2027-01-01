import { Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { AccountLedger, Bill, BillItem, Calculation, Customer, Expense, Payment } from '../models';
import type { AuthRequest } from '../middleware/auth';
import { AppError } from '../utils/appError';
import { logAudit } from '../services/auditService';
import { rebuildCustomerLedger, runWithOptionalTransaction } from '../services/ledgerService';

/**
 * GET /api/customers?search=&includeInactive=false
 */
export async function listCustomers(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const includeInactive = req.query.includeInactive === 'true';

    const filter: Record<string, unknown> = includeInactive ? {} : { isActive: true };
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { phone: regex }, { code: regex }, { address: regex }];
    }

    const [customers, billCounts] = await Promise.all([
      Customer.find(filter).sort({ name: 1 }).lean(),
      Bill.aggregate([
        { $match: { status: { $ne: 'cancelled' } } },
        { $group: { _id: '$customerId', count: { $sum: 1 }, lastBillDate: { $max: '$billDate' } } },
      ]),
    ]);
    const countMap = new Map(billCounts.map((b) => [b._id.toString(), b]));

    const enriched = customers.map((c) => {
      const stat = countMap.get(c._id.toString());
      return {
        ...c,
        billCount: stat?.count ?? 0,
        lastBillDate: stat?.lastBillDate ?? null,
      };
    });

    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/customers
 */
export async function createCustomer(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const {
      name,
      code,
      phone,
      address,
      gstin,
      openingBalancePaise = 0,
      openingBalanceDate,
      defaultDeductionPercent,
      notes,
    } = req.body;

    const customer = await Customer.create({
      name,
      code: code || undefined,
      phone: phone || undefined,
      address: address || undefined,
      gstin: gstin || undefined,
      openingBalancePaise: Math.round(openingBalancePaise),
      openingBalanceDate: openingBalanceDate ? new Date(openingBalanceDate) : new Date(),
      currentBalancePaise: Math.round(openingBalancePaise),
      defaultDeductionPercent,
      notes: notes || undefined,
      createdBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
    });

    if (customer.openingBalancePaise !== 0) {
      await AccountLedger.create({
        customerId: customer._id,
        entryDate: customer.openingBalanceDate || new Date(),
        entryType: 'opening',
        description: 'Opening Balance',
        debitPaise: customer.openingBalancePaise > 0 ? customer.openingBalancePaise : 0,
        creditPaise: customer.openingBalancePaise < 0 ? Math.abs(customer.openingBalancePaise) : 0,
        balanceAfterPaise: customer.openingBalancePaise,
        sequence: 1,
        createdBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
      });
    }

    await logAudit({
      entityType: 'Customer',
      entityId: customer._id.toString(),
      action: 'create',
      actor: req.user,
      afterSnapshot: customer.toJSON() as unknown as Record<string, unknown>,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: customer });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/customers/:id
 */
export async function getCustomerById(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const customer = await Customer.findById(req.params.id).lean();
    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    }
    res.json({ success: true, data: customer });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/customers/:id
 */
export async function updateCustomer(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    }

    const beforeSnapshot = customer.toJSON() as unknown as Record<string, unknown>;
    const fields = [
      'name',
      'code',
      'phone',
      'address',
      'gstin',
      'defaultDeductionPercent',
      'notes',
      'isActive',
    ] as const;

    for (const f of fields) {
      if (req.body[f] !== undefined) {
        (customer as unknown as Record<string, unknown>)[f] = req.body[f] === '' ? undefined : req.body[f];
      }
    }

    let openingChanged = false;
    if (req.body.openingBalancePaise !== undefined) {
      const nextOpening = Math.round(req.body.openingBalancePaise);
      if (nextOpening !== customer.openingBalancePaise) {
        customer.openingBalancePaise = nextOpening;
        openingChanged = true;
      }
    }
    if (req.body.openingBalanceDate !== undefined) {
      customer.openingBalanceDate = new Date(req.body.openingBalanceDate);
      openingChanged = true;
    }

    await customer.save();

    if (openingChanged) {
      const openingEntry = await AccountLedger.findOne({
        customerId: customer._id,
        entryType: 'opening',
        isReversal: false,
      });
      if (openingEntry) {
        openingEntry.entryDate = customer.openingBalanceDate || openingEntry.entryDate;
        openingEntry.debitPaise = customer.openingBalancePaise > 0 ? customer.openingBalancePaise : 0;
        openingEntry.creditPaise =
          customer.openingBalancePaise < 0 ? Math.abs(customer.openingBalancePaise) : 0;
        await openingEntry.save();
      } else if (customer.openingBalancePaise !== 0) {
        await AccountLedger.create({
          customerId: customer._id,
          entryDate: customer.openingBalanceDate || customer.createdAt,
          entryType: 'opening',
          description: 'Opening Balance',
          debitPaise: customer.openingBalancePaise > 0 ? customer.openingBalancePaise : 0,
          creditPaise: customer.openingBalancePaise < 0 ? Math.abs(customer.openingBalancePaise) : 0,
          balanceAfterPaise: customer.openingBalancePaise,
          sequence: 1,
          createdBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
        });
      }
      await rebuildCustomerLedger(customer._id);
    }

    await logAudit({
      entityType: 'Customer',
      entityId: customer._id.toString(),
      action: 'update',
      actor: req.user,
      beforeSnapshot,
      afterSnapshot: customer.toJSON() as unknown as Record<string, unknown>,
      ipAddress: req.ip,
    });

    const refreshed = await Customer.findById(customer._id).lean();
    res.json({ success: true, data: refreshed });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/customers/:id/ledger?from=&to=
 * Returns complete customer-wise running ledger, summary totals, bills, and payments.
 */
export async function getCustomerLedger(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const customer = await Customer.findById(req.params.id).lean();
    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    }

    const fromStr = typeof req.query.from === 'string' ? req.query.from : undefined;
    const toStr = typeof req.query.to === 'string' ? req.query.to : undefined;

    const filter: Record<string, unknown> = { customerId: customer._id };
    if (fromStr || toStr) {
      const dateFilter: Record<string, Date> = {};
      if (fromStr) dateFilter.$gte = new Date(fromStr);
      if (toStr) {
        const end = new Date(toStr);
        end.setHours(23, 59, 59, 999);
        dateFilter.$lte = end;
      }
      filter.entryDate = dateFilter;
    }

    const [entries, recentBills, recentPayments] = await Promise.all([
      AccountLedger.find(filter)
        .sort({ entryDate: 1, sequence: 1, createdAt: 1, _id: 1 })
        .populate('billId', 'billNumber vehicleNumber status paymentStatus')
        .populate('paymentId', 'method referenceNumber')
        .lean(),
      Bill.find({ customerId: customer._id, status: { $ne: 'cancelled' } })
        .sort({ billDate: -1 })
        .limit(30)
        .lean(),
      Payment.find({ customerId: customer._id }).sort({ paymentDate: -1 }).limit(30).lean(),
    ]);

    let totalBilledPaise = 0;
    let totalInterestAdjustmentsPaise = 0;
    let totalPaymentsPaise = 0;

    for (const e of entries) {
      if (e.entryType === 'bill') {
        totalBilledPaise += e.debitPaise - e.creditPaise;
      } else if (e.entryType === 'payment') {
        totalPaymentsPaise += e.creditPaise - e.debitPaise;
      } else if (e.entryType === 'interest' || e.entryType === 'adjustment') {
        totalInterestAdjustmentsPaise += e.debitPaise - e.creditPaise;
      }
    }

    res.json({
      success: true,
      data: {
        customer,
        summary: {
          openingBalancePaise: customer.openingBalancePaise,
          totalBilledPaise,
          totalInterestAdjustmentsPaise,
          totalPaymentsPaise,
          closingBalancePaise: customer.currentBalancePaise,
        },
        entries,
        recentBills,
        recentPayments,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/customers/:id/ledger/adjustment
 * Records an interest charge or manual balance adjustment with a mandatory reason.
 */
export async function addLedgerAdjustment(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    }

    const { entryType, direction, amountPaise, entryDate, description, reason, billId } =
      req.body as {
        entryType: 'interest' | 'adjustment';
        direction: 'debit' | 'credit';
        amountPaise: number;
        entryDate: string;
        description: string;
        reason: string;
        billId?: string;
      };

    const roundedAmount = Math.round(amountPaise);
    const debitPaise = direction === 'debit' ? roundedAmount : 0;
    const creditPaise = direction === 'credit' ? roundedAmount : 0;

    // When linked directly to a billId, update/replace the existing bill interest entry to prevent duplicates
    let entry =
      billId && entryType === 'interest'
        ? await AccountLedger.findOne({
            customerId: customer._id,
            billId: new Types.ObjectId(billId),
            entryType: 'interest',
            isReversal: false,
          })
        : null;

    if (entry) {
      entry.entryDate = new Date(entryDate);
      entry.description = description;
      entry.reason = reason;
      entry.debitPaise = debitPaise;
      entry.creditPaise = creditPaise;
      await entry.save();
    } else {
      const count = await AccountLedger.countDocuments({ customerId: customer._id });
      entry = await AccountLedger.create({
        customerId: customer._id,
        billId: billId ? new Types.ObjectId(billId) : undefined,
        entryDate: new Date(entryDate),
        entryType,
        description,
        reason,
        debitPaise,
        creditPaise,
        balanceAfterPaise: customer.currentBalancePaise,
        sequence: count + 1,
        createdBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
      });
    }

    const newBalance = await rebuildCustomerLedger(customer._id);

    await logAudit({
      entityType: 'AccountLedger',
      entityId: entry._id.toString(),
      action: 'adjust',
      actor: req.user,
      reason,
      afterSnapshot: {
        customerId: customer._id.toString(),
        entryType,
        direction,
        amountPaise: roundedAmount,
        description,
        newBalancePaise: newBalance,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: {
        entry: await AccountLedger.findById(entry._id).lean(),
        currentBalancePaise: newBalance,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/customers/:id
 * Permanently deletes a customer and all their linked bills, calculations, expenses, payments & ledger records.
 */
export async function deleteCustomer(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');

    const beforeSnapshot = {
      name: customer.name,
      phone: customer.phone,
      currentBalancePaise: customer.currentBalancePaise,
    };

    await runWithOptionalTransaction(async (session) => {
      const bills = await Bill.find({ customerId: customer._id }, { _id: 1 }).session(session ?? null);
      const billIds = bills.map((b) => b._id);

      await Promise.all([
        billIds.length > 0 ? BillItem.deleteMany({ billId: { $in: billIds } }).session(session ?? null) : Promise.resolve(),
        billIds.length > 0 ? Calculation.deleteMany({ billId: { $in: billIds } }).session(session ?? null) : Promise.resolve(),
        billIds.length > 0 ? Expense.deleteMany({ billId: { $in: billIds } }).session(session ?? null) : Promise.resolve(),
        AccountLedger.deleteMany({ customerId: customer._id }).session(session ?? null),
        Payment.deleteMany({ customerId: customer._id }).session(session ?? null),
        Bill.deleteMany({ customerId: customer._id }).session(session ?? null),
        Customer.deleteOne({ _id: customer._id }).session(session ?? null),
      ]);
    });

    await logAudit({
      entityType: 'Customer',
      entityId: customer._id.toString(),
      action: 'delete',
      actor: req.user,
      reason: `Deleted customer "${customer.name}" and all linked records`,
      beforeSnapshot,
      ipAddress: req.ip,
    });

    res.json({ success: true, data: { deleted: true, name: customer.name } });
  } catch (err) {
    next(err);
  }
}
