import { Response, NextFunction } from 'express';
import {
  AccountLedger,
  AuditLog,
  Bill,
  BillItem,
  Calculation,
  Customer,
  Expense,
  Payment,
  Settings,
} from '../models';
import { AppError } from '../utils/appError';
import { invalidateSettingsCache } from '../services/settingsService';
import type { AuthRequest } from '../middleware/auth';
import { resolveDateRange } from '../utils/dateRange';

/**
 * GET /api/reports/expenses?range=month&from=&to=
 * Category-wise expense breakdown across all non-cancelled bills.
 */
export async function getExpenseReport(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const range = resolveDateRange(
      typeof req.query.range === 'string' ? req.query.range : 'month',
      typeof req.query.from === 'string' ? req.query.from : undefined,
      typeof req.query.to === 'string' ? req.query.to : undefined
    );

    const bills = await Bill.find({
      billDate: { $gte: range.start, $lte: range.end },
      status: { $ne: 'cancelled' },
    })
      .select('_id billNumber billDate customerNameSnapshot')
      .lean();

    const billIds = bills.map((b) => b._id);

    const [byCategory, recentExpenses] = await Promise.all([
      Expense.aggregate([
        { $match: { billId: { $in: billIds } } },
        {
          $group: {
            _id: '$category',
            totalAmountPaise: { $sum: '$amountPaise' },
            count: { $sum: 1 },
          },
        },
        { $sort: { totalAmountPaise: -1 } },
      ]),
      Expense.find({ billId: { $in: billIds } })
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('billId', 'billNumber billDate customerNameSnapshot')
        .lean(),
    ]);

    const grandTotalPaise = byCategory.reduce((s, c) => s + c.totalAmountPaise, 0);

    res.json({
      success: true,
      data: {
        range: {
          preset: range.preset,
          label: range.label,
          start: range.start.toISOString(),
          end: range.end.toISOString(),
        },
        grandTotalPaise,
        byCategory: byCategory.map((c) => ({
          category: c._id,
          totalAmountPaise: c.totalAmountPaise,
          count: c.count,
        })),
        expenses: recentExpenses,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reports/summary?period=daily|monthly|yearly&year=2026&month=12&date=2026-12-26
 */
export async function getReportSummary(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const period =
      req.query.period === 'daily' || req.query.period === 'yearly' ? req.query.period : 'monthly';
    const now = new Date();
    const year = Number(req.query.year) || now.getFullYear();
    const month = Number(req.query.month) || now.getMonth() + 1;

    let start: Date;
    let end: Date;
    let label: string;

    if (period === 'daily') {
      const dateStr = typeof req.query.date === 'string' ? req.query.date : '';
      const d = dateStr ? new Date(dateStr) : now;
      start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
      end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
      label = start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } else if (period === 'yearly') {
      start = new Date(year, 0, 1, 0, 0, 0, 0);
      end = new Date(year, 11, 31, 23, 59, 59, 999);
      label = `Year ${year}`;
    } else {
      start = new Date(year, month - 1, 1, 0, 0, 0, 0);
      end = new Date(year, month, 0, 23, 59, 59, 999);
      label = start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    }

    const billMatch = { billDate: { $gte: start, $lte: end }, status: { $ne: 'cancelled' } };

    const [totalsAgg, paymentAgg, customerAgg, trendAgg, outstandingAgg, bills] = await Promise.all([
      Bill.aggregate([
        { $match: billMatch },
        {
          $group: {
            _id: null,
            billCount: { $sum: 1 },
            totalGrossWeight: { $sum: '$totalGrossWeight' },
            totalNetWeight: { $sum: '$totalNetWeight' },
            productAmountPaise: { $sum: '$productAmountPaise' },
            totalExpensesPaise: { $sum: '$totalExpensesPaise' },
            transactionAmountPaise: { $sum: '$finalTransactionAmountPaise' },
          },
        },
      ]),
      Payment.aggregate([
        { $match: { paymentDate: { $gte: start, $lte: end } } },
        {
          $group: {
            _id: null,
            paymentsReceivedPaise: { $sum: '$amountPaise' },
            paymentCount: { $sum: 1 },
          },
        },
      ]),
      Bill.aggregate([
        { $match: billMatch },
        {
          $group: {
            _id: '$customerId',
            customerName: { $first: '$customerNameSnapshot' },
            billCount: { $sum: 1 },
            netWeight: { $sum: '$totalNetWeight' },
            transactionAmountPaise: { $sum: '$finalTransactionAmountPaise' },
          },
        },
        { $sort: { transactionAmountPaise: -1 } },
        { $limit: 15 },
      ]),
      Bill.aggregate([
        { $match: billMatch },
        {
          $group: {
            _id:
              period === 'yearly'
                ? { $month: '$billDate' }
                : { $dayOfMonth: '$billDate' },
            billCount: { $sum: 1 },
            amountPaise: { $sum: '$finalTransactionAmountPaise' },
            netWeight: { $sum: '$totalNetWeight' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Customer.aggregate([
        { $match: { isActive: true } },
        {
          $group: {
            _id: null,
            totalOutstandingPaise: {
              $sum: { $cond: [{ $gt: ['$currentBalancePaise', 0] }, '$currentBalancePaise', 0] },
            },
          },
        },
      ]),
      Bill.find(billMatch)
        .sort({ billDate: -1 })
        .select(
          'billNumber billDate customerNameSnapshot vehicleNumber totalGrossWeight totalNetWeight productAmountPaise totalExpensesPaise finalTransactionAmountPaise paidAmountPaise paymentStatus status'
        )
        .limit(300)
        .lean(),
    ]);

    const billIds = bills.map((b) => b._id);
    const expenseBreakdown = await Expense.aggregate([
      { $match: { billId: { $in: billIds } } },
      {
        $group: {
          _id: '$category',
          totalAmountPaise: { $sum: '$amountPaise' },
        },
      },
      { $sort: { totalAmountPaise: -1 } },
    ]);

    const totals = totalsAgg[0] ?? {
      billCount: 0,
      totalGrossWeight: 0,
      totalNetWeight: 0,
      productAmountPaise: 0,
      totalExpensesPaise: 0,
      transactionAmountPaise: 0,
    };
    const payments = paymentAgg[0] ?? { paymentsReceivedPaise: 0, paymentCount: 0 };

    res.json({
      success: true,
      data: {
        period,
        label,
        start: start.toISOString(),
        end: end.toISOString(),
        totals: {
          ...totals,
          totalGrossWeight: Number(totals.totalGrossWeight.toFixed(3)),
          totalNetWeight: Number(totals.totalNetWeight.toFixed(3)),
          paymentsReceivedPaise: payments.paymentsReceivedPaise,
          paymentCount: payments.paymentCount,
          outstandingBalancePaise: outstandingAgg[0]?.totalOutstandingPaise ?? 0,
        },
        trend: trendAgg.map((t) => ({
          bucket: t._id,
          label:
            period === 'yearly'
              ? new Date(year, t._id - 1, 1).toLocaleDateString('en-IN', { month: 'short' })
              : String(t._id),
          billCount: t.billCount,
          amountPaise: t.amountPaise,
          netWeight: Number(t.netWeight.toFixed(2)),
        })),
        customerBreakdown: customerAgg,
        expenseBreakdown: expenseBreakdown.map((e) => ({
          category: e._id,
          totalAmountPaise: e.totalAmountPaise,
        })),
        bills,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/backup/export (Admin only) — Full JSON snapshot of business collections for cloud backup
 */
/**
 * POST /api/reports/reset-data (Admin only, requires confirmText: "DELETE_ALL_DATA")
 * Wipes all business records while preserving owner login accounts and APARNA SEA FOODS settings.
 */
export async function resetBusinessData(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (req.body?.confirmText !== 'DELETE_ALL_DATA') {
      throw new AppError(
        'Confirmation text DELETE_ALL_DATA is required to clear all business records.',
        400,
        'CONFIRM_REQUIRED'
      );
    }

    const [
      customers,
      bills,
      billItems,
      calculations,
      expenses,
      payments,
      accountLedger,
      auditLogs,
    ] = await Promise.all([
      Customer.deleteMany({}),
      Bill.deleteMany({}),
      BillItem.deleteMany({}),
      Calculation.deleteMany({}),
      Expense.deleteMany({}),
      Payment.deleteMany({}),
      AccountLedger.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);

    await Settings.updateOne({ key: 'global' }, { $set: { nextBillSequence: 1 } });
    invalidateSettingsCache();

    res.json({
      success: true,
      data: {
        message: 'All business data deleted cleanly. Owner login and settings preserved.',
        deleted: {
          customers: customers.deletedCount,
          bills: bills.deletedCount,
          billItems: billItems.deletedCount,
          calculations: calculations.deletedCount,
          expenses: expenses.deletedCount,
          payments: payments.deletedCount,
          accountLedger: accountLedger.deletedCount,
          auditLogs: auditLogs.deletedCount,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function exportBackup(_req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const [customers, bills, billItems, calculations, expenses, payments, ledger, settings] =
      await Promise.all([
        Customer.find().lean(),
        Bill.find().lean(),
        BillItem.find().lean(),
        Calculation.find().lean(),
        Expense.find().lean(),
        Payment.find().lean(),
        AccountLedger.find().lean(),
        Settings.find().lean(),
      ]);

    res.json({
      success: true,
      data: {
        exportedAt: new Date().toISOString(),
        version: '1.0',
        counts: {
          customers: customers.length,
          bills: bills.length,
          billItems: billItems.length,
          calculations: calculations.length,
          expenses: expenses.length,
          payments: payments.length,
          ledgerEntries: ledger.length,
        },
        collections: {
          settings,
          customers,
          bills,
          billItems,
          calculations,
          expenses,
          payments,
          accountLedger: ledger,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}
