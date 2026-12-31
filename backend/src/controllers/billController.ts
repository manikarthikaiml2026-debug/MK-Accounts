import { Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import {
  AccountLedger,
  AuditLog,
  Bill,
  BillItem,
  Calculation,
  Customer,
  Expense,
  Payment,
  type IExpense,
} from '../models';
import type { AuthRequest } from '../middleware/auth';
import { AppError } from '../utils/appError';
import {
  applyExpenseTreatment,
  calculateBillRow,
  type ExpenseTreatment,
  type RoundingMode,
} from '../utils/calculation';
import { logAudit } from '../services/auditService';
import { getOrCreateSettings } from '../services/settingsService';
import { bumpBillSequenceIfNeeded, peekNextBillNumber } from '../services/billNumberService';
import {
  getCustomerBalanceBeforeBill,
  rebuildCustomerLedger,
  runWithOptionalTransaction,
  syncBillPaymentStatus,
  upsertBillLedgerEntry,
} from '../services/ledgerService';

function recomputeFinalAmount(
  productPaise: number,
  expensesPaise: number,
  treatment: ExpenseTreatment,
  farmerCuttingPaise = 0
) {
  return applyExpenseTreatment(productPaise, expensesPaise, treatment, farmerCuttingPaise);
}

/**
 * Helper to fetch a bill with items, calculation, expenses, customer, and account snapshot.
 */
async function buildFullTransactionPayload(billId: string | Types.ObjectId) {
  const bill = await Bill.findById(billId)
    .populate('customerId', 'name phone address gstin currentBalancePaise openingBalancePaise')
    .lean();

  if (!bill) {
    throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');
  }

  const [items, calculation, expenses, settings, auditLogs] = await Promise.all([
    BillItem.find({ billId: bill._id }).sort({ serialNumber: 1 }).lean(),
    Calculation.findOne({ billId: bill._id }).lean(),
    Expense.find({ billId: bill._id }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    getOrCreateSettings(),
    AuditLog.find({
      entityType: { $in: ['Bill', 'Calculation', 'Expense'] },
      entityId: bill._id.toString(),
    })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
  ]);

  const cId =
    typeof bill.customerId === 'object' && bill.customerId !== null && '_id' in bill.customerId
      ? (bill.customerId as { _id: Types.ObjectId })._id
      : (bill.customerId as Types.ObjectId);

  const accountSummary = await getCustomerBalanceBeforeBill({
    customerId: cId,
    billId: bill._id,
    billDate: bill.billDate,
  });

  // Always return fixed 4 expenses template info cleanly
  return {
    bill,
    items,
    calculation,
    expenses,
    accountSummary,
    business: {
      appName: settings.appName,
      businessName: settings.businessName,
      businessSubtitle: settings.businessSubtitle,
      businessAddress: settings.businessAddress,
      gstin: settings.gstin,
      contactPhone: settings.contactPhone,
    },
    auditLogs,
  };
}

/**
 * GET /api/bills/next-number
 */
export async function getNextBillNumber(_req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const nextNumber = await peekNextBillNumber();
    res.json({ success: true, data: { billNumber: nextNumber } });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/bills?search=&customerId=&vehicleNumber=&status=&paymentStatus=&from=&to=&month=&year=&page=1&limit=50
 */
export async function listBills(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const filter: Record<string, unknown> = {};
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ billNumber: regex }, { customerNameSnapshot: regex }, { vehicleNumber: regex }];
    }

    if (typeof req.query.customerId === 'string' && req.query.customerId) {
      filter.customerId = new Types.ObjectId(req.query.customerId);
    }
    if (typeof req.query.vehicleNumber === 'string' && req.query.vehicleNumber.trim()) {
      filter.vehicleNumber = new RegExp(req.query.vehicleNumber.trim(), 'i');
    }
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }
    if (typeof req.query.paymentStatus === 'string' && req.query.paymentStatus) {
      filter.paymentStatus = req.query.paymentStatus;
    }

    // Date range or month/year filter
    if (typeof req.query.from === 'string' || typeof req.query.to === 'string') {
      const df: Record<string, Date> = {};
      if (typeof req.query.from === 'string' && req.query.from) df.$gte = new Date(req.query.from);
      if (typeof req.query.to === 'string' && req.query.to) {
        const end = new Date(req.query.to);
        end.setHours(23, 59, 59, 999);
        df.$lte = end;
      }
      filter.billDate = df;
    } else if (req.query.year) {
      const year = Number(req.query.year);
      if (Number.isInteger(year) && year >= 2000 && year <= 2100) {
        if (req.query.month) {
          const month = Number(req.query.month) - 1;
          filter.billDate = {
            $gte: new Date(year, month, 1, 0, 0, 0, 0),
            $lte: new Date(year, month + 1, 0, 23, 59, 59, 999),
          };
        } else {
          filter.billDate = {
            $gte: new Date(year, 0, 1, 0, 0, 0, 0),
            $lte: new Date(year, 11, 31, 23, 59, 59, 999),
          };
        }
      }
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const skip = (page - 1) * limit;

    const [bills, total] = await Promise.all([
      Bill.find(filter)
        .sort({ billDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('customerId', 'name phone')
        .lean(),
      Bill.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        items: bills,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/bills — Module 1 (Page 1: Bill of Supply Entry)
 * Creates the Bill + dynamic BillItems and returns the MongoDB billId used across Pages 2–4.
 */
export async function createBill(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const {
      billNumber,
      billDate,
      customerId,
      vehicleNumber,
      driverName,
      driverMobile,
      items,
      remarks,
      status = 'page1_saved',
      clientRequestId,
    } = req.body;

    // Idempotency for offline sync
    if (clientRequestId) {
      const existing = await Bill.findOne({ clientRequestId }).lean();
      if (existing) {
        const full = await buildFullTransactionPayload(existing._id);
        res.status(200).json({ success: true, data: full, duplicatePrevented: true });
        return;
      }
    }

    const customer = await Customer.findById(customerId).lean();
    if (!customer) {
      throw new AppError('Selected customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    }

    const settings = await getOrCreateSettings();
    const resolvedBillNumber = (billNumber?.trim() || (await peekNextBillNumber())).toUpperCase();

    const normalizedItems = (items as Array<{
      particulars: string;
      count?: string;
      boxes: number;
      boxWeight?: number | null;
      totalWeight?: number | null;
    }>).map((item, idx) => {
      const boxes = Number(item.boxes) || 0;
      const boxWeight =
        item.boxWeight !== undefined && item.boxWeight !== null ? Number(item.boxWeight) : undefined;
      const hasManualTotal = item.totalWeight !== undefined && item.totalWeight !== null;
      const totalWeight = hasManualTotal
        ? Number(item.totalWeight)
        : boxWeight !== undefined
        ? Number((boxes * boxWeight).toFixed(3))
        : 0;
      return {
        serialNumber: idx + 1,
        particulars: item.particulars.trim(),
        count: item.count?.trim() || '',
        boxes,
        boxWeight,
        totalWeight,
        isManualTotalWeight: hasManualTotal,
      };
    });

    const totalBoxes = normalizedItems.reduce((acc, r) => acc + r.boxes, 0);
    const totalGrossWeight = Number(
      normalizedItems.reduce((acc, r) => acc + r.totalWeight, 0).toFixed(3)
    );

    const createdBill = await Bill.create({
      billNumber: resolvedBillNumber,
      billDate: new Date(billDate),
      customerId: customer._id,
      customerNameSnapshot: customer.name,
      vehicleNumber: vehicleNumber.trim().toUpperCase(),
      driverName: driverName?.trim() || '',
      driverMobile: driverMobile?.trim() || '',
      totalBoxes,
      totalGrossWeight,
      expenseTreatment: settings.defaultExpenseTreatment,
      status: status === 'draft' ? 'draft' : 'page1_saved',
      remarks: remarks?.trim() || undefined,
      clientRequestId: clientRequestId || undefined,
      createdBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
      updatedBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
    });

    await BillItem.insertMany(
      normalizedItems.map((it) => ({
        ...it,
        billId: createdBill._id,
      }))
    );

    await bumpBillSequenceIfNeeded(resolvedBillNumber);

    await logAudit({
      entityType: 'Bill',
      entityId: createdBill._id.toString(),
      action: 'create',
      actor: req.user,
      reason: `Created Bill #${resolvedBillNumber} for ${customer.name}`,
      afterSnapshot: {
        billNumber: resolvedBillNumber,
        customerName: customer.name,
        totalBoxes,
        totalGrossWeight,
        items: normalizedItems,
      },
      ipAddress: req.ip,
    });

    const full = await buildFullTransactionPayload(createdBill._id);
    res.status(201).json({ success: true, data: full });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/bills/:id — Full transaction payload (Bill + Items + Calculation + Expenses + Account)
 */
export async function getBillById(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const full = await buildFullTransactionPayload(req.params.id);
    res.json({ success: true, data: full });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/bills/:id — Update Page 1 basic details & particulars rows
 */
export async function updateBill(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) {
      throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');
    }
    if (bill.isLocked) {
      throw new AppError('This bill is locked. An admin must unlock it before editing.', 423, 'BILL_LOCKED');
    }

    const beforeSnapshot = {
      billNumber: bill.billNumber,
      billDate: bill.billDate,
      customerId: bill.customerId.toString(),
      vehicleNumber: bill.vehicleNumber,
      totalBoxes: bill.totalBoxes,
      totalGrossWeight: bill.totalGrossWeight,
    };

    const previousCustomerId = bill.customerId;
    const {
      billNumber,
      billDate,
      customerId,
      vehicleNumber,
      driverName,
      driverMobile,
      items,
      remarks,
      status,
      reason,
    } = req.body;

    if (customerId && customerId !== bill.customerId.toString()) {
      const customer = await Customer.findById(customerId).lean();
      if (!customer) throw new AppError('Selected customer not found.', 404, 'CUSTOMER_NOT_FOUND');
      bill.customerId = customer._id;
      bill.customerNameSnapshot = customer.name;
    }

    if (billNumber) bill.billNumber = billNumber.trim().toUpperCase();
    if (billDate) bill.billDate = new Date(billDate);
    if (vehicleNumber) bill.vehicleNumber = vehicleNumber.trim().toUpperCase();
    if (driverName !== undefined) bill.driverName = driverName.trim();
    if (driverMobile !== undefined) bill.driverMobile = driverMobile.trim();
    if (remarks !== undefined) bill.remarks = remarks.trim() || undefined;
    if (status && bill.status !== 'finalized') {
      bill.status = status;
    }

    if (Array.isArray(items)) {
      const normalizedItems = items.map((item, idx) => {
        const boxes = Number(item.boxes) || 0;
        const boxWeight =
          item.boxWeight !== undefined && item.boxWeight !== null ? Number(item.boxWeight) : undefined;
        const hasManualTotal = item.totalWeight !== undefined && item.totalWeight !== null;
        const totalWeight = hasManualTotal
          ? Number(item.totalWeight)
          : boxWeight !== undefined
          ? Number((boxes * boxWeight).toFixed(3))
          : 0;
        return {
          billId: bill._id,
          serialNumber: idx + 1,
          particulars: String(item.particulars).trim(),
          count: item.count ? String(item.count).trim() : '',
          boxes,
          boxWeight,
          totalWeight,
          isManualTotalWeight: hasManualTotal,
        };
      });

      await BillItem.deleteMany({ billId: bill._id });
      const inserted = await BillItem.insertMany(normalizedItems);

      bill.totalBoxes = inserted.reduce((acc, r) => acc + r.boxes, 0);
      bill.totalGrossWeight = Number(
        inserted.reduce((acc, r) => acc + r.totalWeight, 0).toFixed(3)
      );

      // Keep existing calculation rows synced if their gross weights changed?
      // Do not destroy user's rates; only flag recalculation via bill update (Page 2 will auto-match by particulars/serial).
    }

    bill.updatedBy = req.user ? new Types.ObjectId(req.user.id) : undefined;
    await bill.save();

    if (bill.status === 'finalized') {
      await upsertBillLedgerEntry({
        billId: bill._id,
        customerId: bill.customerId,
        previousCustomerId,
        billNumber: bill.billNumber,
        entryDate: bill.billDate,
        amountPaise: bill.finalTransactionAmountPaise,
        actor: req.user,
      });
    }

    await logAudit({
      entityType: 'Bill',
      entityId: bill._id.toString(),
      action: 'update',
      actor: req.user,
      reason: reason || 'Updated Bill Page 1',
      beforeSnapshot,
      afterSnapshot: {
        billNumber: bill.billNumber,
        billDate: bill.billDate,
        customerId: bill.customerId.toString(),
        vehicleNumber: bill.vehicleNumber,
        totalBoxes: bill.totalBoxes,
        totalGrossWeight: bill.totalGrossWeight,
      },
      ipAddress: req.ip,
    });

    const full = await buildFullTransactionPayload(bill._id);
    res.json({ success: true, data: full });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/bills/:id/calculation — Module 2 (Page 2: Weight & Amount Calculation)
 * Automatically computes deduction weight, net weight, and amount with explicit manual overrides.
 */
export async function saveCalculation(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');
    if (bill.isLocked) {
      throw new AppError('This bill is locked. An admin must unlock it before editing.', 423, 'BILL_LOCKED');
    }

    const settings = await getOrCreateSettings();
    const {
      defaultDeductionPercent = settings.defaultDeductionPercent,
      weightPrecision = settings.weightPrecision,
      weightRoundingMode = settings.weightRoundingMode,
      amountRoundingMode = settings.amountRoundingMode,
      rows,
      reason,
    } = req.body as {
      defaultDeductionPercent?: number;
      weightPrecision?: number;
      weightRoundingMode?: RoundingMode;
      amountRoundingMode?: RoundingMode;
      rows: Array<{
        billItemId?: string;
        particulars: string;
        grossWeight: number;
        deductionPercent?: number;
        manualNetWeight?: number | null;
        adjustmentNote?: string;
        ratePaise: number;
        manualAmountPaise?: number | null;
      }>;
      reason?: string;
    };

    const previousCalc = await Calculation.findOne({ billId: bill._id }).lean();

    const computedRows = rows.map((row, idx) => {
      const calc = calculateBillRow({
        grossWeight: Number(row.grossWeight),
        deductionPercent:
          row.deductionPercent !== undefined ? Number(row.deductionPercent) : defaultDeductionPercent,
        ratePaise: Math.round(Number(row.ratePaise)),
        manualNetWeight:
          row.manualNetWeight !== undefined && row.manualNetWeight !== null
            ? Number(row.manualNetWeight)
            : null,
        manualAmountPaise:
          row.manualAmountPaise !== undefined && row.manualAmountPaise !== null
            ? Math.round(Number(row.manualAmountPaise))
            : null,
        weightPrecision,
        weightRoundingMode,
        amountRoundingMode,
      });

      return {
        billItemId: row.billItemId ? new Types.ObjectId(row.billItemId) : undefined,
        serialNumber: idx + 1,
        particulars: row.particulars.trim(),
        ...calc,
        adjustmentNote: row.adjustmentNote?.trim() || undefined,
      };
    });

    const totalGrossWeight = Number(
      computedRows.reduce((s, r) => s + r.grossWeight, 0).toFixed(3)
    );
    const totalDeductionWeight = Number(
      computedRows.reduce((s, r) => s + r.deductionWeight, 0).toFixed(3)
    );
    const totalNetWeight = Number(
      computedRows.reduce((s, r) => s + r.netWeight, 0).toFixed(3)
    );
    const totalProductAmountPaise = computedRows.reduce((s, r) => s + r.amountPaise, 0);

    await Calculation.findOneAndUpdate(
      { billId: bill._id },
      {
        $set: {
          defaultDeductionPercent,
          weightPrecision,
          weightRoundingMode,
          amountRoundingMode,
          rows: computedRows,
          totalGrossWeight,
          totalDeductionWeight,
          totalNetWeight,
          totalProductAmountPaise,
          updatedBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    bill.totalGrossWeight = totalGrossWeight;
    bill.totalDeductionWeight = totalDeductionWeight;
    bill.totalNetWeight = totalNetWeight;
    bill.productAmountPaise = totalProductAmountPaise;
    bill.finalTransactionAmountPaise = recomputeFinalAmount(
      totalProductAmountPaise,
      bill.totalExpensesPaise,
      bill.expenseTreatment,
      bill.farmerCuttingPaise || 0
    );
    if (bill.status === 'draft' || bill.status === 'page1_saved') {
      bill.status = 'calculated';
    }
    bill.updatedBy = req.user ? new Types.ObjectId(req.user.id) : undefined;
    await bill.save();

    if (bill.status === 'finalized') {
      await upsertBillLedgerEntry({
        billId: bill._id,
        customerId: bill.customerId,
        billNumber: bill.billNumber,
        entryDate: bill.billDate,
        amountPaise: bill.finalTransactionAmountPaise,
        actor: req.user,
      });
      await syncBillPaymentStatus(bill._id);
    }

    await logAudit({
      entityType: 'Calculation',
      entityId: bill._id.toString(),
      action: previousCalc ? 'update' : 'create',
      actor: req.user,
      reason: reason || `Bill #${bill.billNumber}: Saved weight and amount calculation`,
      beforeSnapshot: previousCalc
        ? {
            billNumber: bill.billNumber,
            totalNetWeight: previousCalc.totalNetWeight,
            totalProductAmountPaise: previousCalc.totalProductAmountPaise,
          }
        : null,
      afterSnapshot: {
        billNumber: bill.billNumber,
        totalNetWeight,
        totalProductAmountPaise,
        finalTransactionAmountPaise: bill.finalTransactionAmountPaise,
      },
      ipAddress: req.ip,
    });

    const full = await buildFullTransactionPayload(bill._id);
    res.json({ success: true, data: full });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/bills/:id/expenses — Module 3 (Page 3: Expenses & Expense Treatment)
 */
export async function saveExpenses(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');
    if (bill.isLocked) {
      throw new AppError('This bill is locked. An admin must unlock it before editing.', 423, 'BILL_LOCKED');
    }

    const { expenses, expenseTreatment, farmerCuttingPaise, reason } = req.body as {
      expenses: Array<{
        category: IExpense['category'];
        name: string;
        quantity?: number | null;
        ratePaise?: number | null;
        amountPaise?: number | null;
        description?: string;
        isFixed?: boolean;
      }>;
      expenseTreatment: ExpenseTreatment;
      farmerCuttingPaise?: number;
      reason?: string;
    };

    const previousExpenses = await Expense.find({ billId: bill._id }).lean();

    const normalized = expenses.map((exp, idx) => {
      const hasQtyAndRate =
        exp.quantity !== undefined &&
        exp.quantity !== null &&
        exp.ratePaise !== undefined &&
        exp.ratePaise !== null &&
        exp.quantity > 0;
      const computedAmount = hasQtyAndRate
        ? Math.round(Number(exp.quantity) * Number(exp.ratePaise))
        : 0;
      const amountPaise =
        exp.amountPaise !== undefined && exp.amountPaise !== null
          ? Math.round(Number(exp.amountPaise))
          : computedAmount;

      return {
        billId: bill._id,
        category: exp.category,
        name: exp.name.trim(),
        quantity: exp.quantity ?? undefined,
        ratePaise: exp.ratePaise !== undefined && exp.ratePaise !== null ? Math.round(exp.ratePaise) : undefined,
        amountPaise: Math.max(0, amountPaise),
        description: exp.description?.trim() || undefined,
        isFixed: Boolean(
          exp.isFixed ?? ['ice', 'packing_boys', 'gumasta', 'vehicle'].includes(exp.category)
        ),
        sortOrder: idx + 1,
      };
    });

    await Expense.deleteMany({ billId: bill._id });
    if (normalized.length > 0) {
      await Expense.insertMany(normalized);
    }

    const totalExpensesPaise = normalized.reduce((s, e) => s + e.amountPaise, 0);
    // Re-sync productAmountPaise from Calculation if present so totals can never drift
    const existingCalc = await Calculation.findOne({ billId: bill._id }).lean();
    if (existingCalc) {
      bill.productAmountPaise = existingCalc.totalProductAmountPaise;
    }
    const resolvedCuttingPaise =
      farmerCuttingPaise !== undefined
        ? Math.max(0, Math.round(Number(farmerCuttingPaise) || 0))
        : bill.farmerCuttingPaise || 0;
    bill.totalExpensesPaise = totalExpensesPaise;
    bill.expenseTreatment = expenseTreatment;
    bill.farmerCuttingPaise = resolvedCuttingPaise;
    bill.finalTransactionAmountPaise = recomputeFinalAmount(
      bill.productAmountPaise,
      totalExpensesPaise,
      expenseTreatment,
      resolvedCuttingPaise
    );
    bill.updatedBy = req.user ? new Types.ObjectId(req.user.id) : undefined;

    // Automatically post/update the bill in AccountLedger as soon as calculation + expenses are saved.
    // Prevents an orphaned payment (e.g. -₹12,00,000) from showing as the next bill's Previous Balance
    // if a user shares the Step 4 card before explicitly pressing "Save Transaction to Ledger".
    if (existingCalc && existingCalc.rows.length > 0 && bill.status !== 'cancelled') {
      bill.status = 'finalized';
      bill.finalizedAt = bill.finalizedAt || new Date();
      bill.finalizedBy = bill.finalizedBy || (req.user ? new Types.ObjectId(req.user.id) : undefined);
    }
    await bill.save();

    if (bill.status === 'finalized') {
      await upsertBillLedgerEntry({
        billId: bill._id,
        customerId: bill.customerId,
        billNumber: bill.billNumber,
        entryDate: bill.billDate,
        amountPaise: bill.finalTransactionAmountPaise,
        actor: req.user,
      });
      await syncBillPaymentStatus(bill._id);
    }

    await logAudit({
      entityType: 'Expense',
      entityId: bill._id.toString(),
      action: previousExpenses.length > 0 ? 'update' : 'create',
      actor: req.user,
      reason: reason || `Bill #${bill.billNumber}: Updated bill expenses`,
      beforeSnapshot: {
        billNumber: bill.billNumber,
        totalExpensesPaise: previousExpenses.reduce((s, e) => s + e.amountPaise, 0),
      },
      afterSnapshot: {
        billNumber: bill.billNumber,
        totalExpensesPaise,
        expenseTreatment,
        farmerCuttingPaise: resolvedCuttingPaise,
        finalTransactionAmountPaise: bill.finalTransactionAmountPaise,
      },
      ipAddress: req.ip,
    });

    const full = await buildFullTransactionPayload(bill._id);
    res.json({ success: true, data: full });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/bills/:id/finalize — Posts transaction to Customer AccountLedger (idempotent)
 */
export async function finalizeBill(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');

    const lock = Boolean(req.body?.lock);
    const calc = await Calculation.findOne({ billId: bill._id }).lean();
    if (!calc || calc.rows.length === 0) {
      throw new AppError(
        'Please complete Page 2 (Weight & Amount Calculation) before saving the transaction.',
        400,
        'CALCULATION_REQUIRED'
      );
    }

    await runWithOptionalTransaction(async (session) => {
      // Always recompute product amount, expenses, and final total from authoritative collections
      const [expList] = await Promise.all([
        Expense.find({ billId: bill._id }).session(session ?? null).lean(),
      ]);
      const authoritativeExpensesPaise = expList.reduce((s, e) => s + e.amountPaise, 0);
      bill.productAmountPaise = calc.totalProductAmountPaise;
      bill.totalExpensesPaise = authoritativeExpensesPaise;
      bill.finalTransactionAmountPaise = recomputeFinalAmount(
        bill.productAmountPaise,
        bill.totalExpensesPaise,
        bill.expenseTreatment,
        bill.farmerCuttingPaise || 0
      );
      bill.status = 'finalized';
      bill.finalizedAt = bill.finalizedAt || new Date();
      bill.finalizedBy = req.user ? new Types.ObjectId(req.user.id) : bill.finalizedBy;
      if (lock) bill.isLocked = true;
      bill.updatedBy = req.user ? new Types.ObjectId(req.user.id) : undefined;
      await bill.save({ session: session ?? undefined });

      await upsertBillLedgerEntry({
        billId: bill._id,
        customerId: bill.customerId,
        billNumber: bill.billNumber,
        entryDate: bill.billDate,
        amountPaise: bill.finalTransactionAmountPaise,
        actor: req.user,
        session,
      });
    });

    await syncBillPaymentStatus(bill._id);

    await logAudit({
      entityType: 'Bill',
      entityId: bill._id.toString(),
      action: 'finalize',
      actor: req.user,
      reason: lock ? 'Finalized and locked transaction' : 'Saved transaction to customer ledger',
      afterSnapshot: {
        billNumber: bill.billNumber,
        finalTransactionAmountPaise: bill.finalTransactionAmountPaise,
        isLocked: bill.isLocked,
      },
      ipAddress: req.ip,
    });

    const full = await buildFullTransactionPayload(bill._id);
    res.json({ success: true, data: full });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/bills/:id/lock — Admin lock/unlock toggle
 */
export async function toggleBillLock(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');

    const { locked, reason } = req.body as { locked: boolean; reason?: string };
    bill.isLocked = locked;
    await bill.save();

    await logAudit({
      entityType: 'Bill',
      entityId: bill._id.toString(),
      action: locked ? 'finalize' : 'unlock',
      actor: req.user,
      reason: reason || (locked ? 'Locked by admin' : 'Unlocked by admin for editing'),
      afterSnapshot: { isLocked: locked },
      ipAddress: req.ip,
    });

    const full = await buildFullTransactionPayload(bill._id);
    res.json({ success: true, data: full });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/bills/:id/duplicate — Copies a previous bill's items/rates/expenses into a new draft
 */
export async function duplicateBill(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const sourceBill = await Bill.findById(req.params.id).lean();
    if (!sourceBill) throw new AppError('Source bill not found.', 404, 'BILL_NOT_FOUND');

    const [sourceItems, sourceExpenses] = await Promise.all([
      BillItem.find({ billId: sourceBill._id }).sort({ serialNumber: 1 }).lean(),
      Expense.find({ billId: sourceBill._id }).sort({ sortOrder: 1 }).lean(),
    ]);

    const nextNumber = await peekNextBillNumber();
    const newBill = await Bill.create({
      billNumber: nextNumber,
      billDate: new Date(),
      customerId: sourceBill.customerId,
      customerNameSnapshot: sourceBill.customerNameSnapshot,
      vehicleNumber: sourceBill.vehicleNumber,
      driverName: sourceBill.driverName,
      driverMobile: sourceBill.driverMobile,
      totalBoxes: sourceBill.totalBoxes,
      totalGrossWeight: sourceBill.totalGrossWeight,
      expenseTreatment: sourceBill.expenseTreatment,
      status: 'draft',
      remarks: `Duplicated from Bill #${sourceBill.billNumber}`,
      createdBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
      updatedBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
    });

    if (sourceItems.length > 0) {
      await BillItem.insertMany(
        sourceItems.map((i) => ({
          billId: newBill._id,
          serialNumber: i.serialNumber,
          particulars: i.particulars,
          count: i.count,
          boxes: i.boxes,
          boxWeight: i.boxWeight,
          totalWeight: i.totalWeight,
          isManualTotalWeight: i.isManualTotalWeight,
        }))
      );
    }

    if (sourceExpenses.length > 0) {
      await Expense.insertMany(
        sourceExpenses.map((e) => ({
          billId: newBill._id,
          category: e.category,
          name: e.name,
          quantity: e.quantity,
          ratePaise: e.ratePaise,
          amountPaise: e.amountPaise,
          description: e.description,
          isFixed: e.isFixed,
          sortOrder: e.sortOrder,
        }))
      );
      newBill.totalExpensesPaise = sourceExpenses.reduce((s, e) => s + e.amountPaise, 0);
      await newBill.save();
    }

    await bumpBillSequenceIfNeeded(nextNumber);

    await logAudit({
      entityType: 'Bill',
      entityId: newBill._id.toString(),
      action: 'create',
      actor: req.user,
      reason: `Duplicated from Bill #${sourceBill.billNumber}`,
      afterSnapshot: { billNumber: nextNumber },
      ipAddress: req.ip,
    });

    const full = await buildFullTransactionPayload(newBill._id);
    res.status(201).json({ success: true, data: full });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/bills/:id (Admin only) — Permanently deletes a single bill, its items,
 * calculations, expenses, bill-linked payments & ledger entries, and rebuilds the customer's balance.
 */
export async function deleteOrCancelBill(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');

    const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Deleted by admin';
    const customerId = bill.customerId;
    const beforeSnapshot = {
      billNumber: bill.billNumber,
      customerName: bill.customerNameSnapshot,
      finalTransactionAmountPaise: bill.finalTransactionAmountPaise,
      status: bill.status,
    };

    await runWithOptionalTransaction(async (session) => {
      await Promise.all([
        AccountLedger.deleteMany({ billId: bill._id }).session(session ?? null),
        Payment.deleteMany({ billId: bill._id }).session(session ?? null),
        BillItem.deleteMany({ billId: bill._id }).session(session ?? null),
        Calculation.deleteMany({ billId: bill._id }).session(session ?? null),
        Expense.deleteMany({ billId: bill._id }).session(session ?? null),
        Bill.deleteOne({ _id: bill._id }).session(session ?? null),
      ]);

      await rebuildCustomerLedger(customerId, session);
    });

    await logAudit({
      entityType: 'Bill',
      entityId: bill._id.toString(),
      action: 'delete',
      actor: req.user,
      reason,
      beforeSnapshot,
      ipAddress: req.ip,
    });

    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
}
