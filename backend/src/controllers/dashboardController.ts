import { Response, NextFunction } from 'express';
import { Bill, Customer, Payment } from '../models';
import { resolveDateRange } from '../utils/dateRange';
import type { AuthRequest } from '../middleware/auth';

/**
 * GET /api/dashboard?range=today|yesterday|week|month|custom&from=YYYY-MM-DD&to=YYYY-MM-DD
 * Aggregates live MongoDB metrics for the selected date range.
 */
export async function getDashboardSummary(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rangeParam = typeof req.query.range === 'string' ? req.query.range : 'today';
    const fromParam = typeof req.query.from === 'string' ? req.query.from : undefined;
    const toParam = typeof req.query.to === 'string' ? req.query.to : undefined;

    const range = resolveDateRange(rangeParam, fromParam, toParam);

    const [billAgg, paymentAgg, outstandingAgg, customerCount, draftCount] = await Promise.all([
      Bill.aggregate([
        {
          $match: {
            billDate: { $gte: range.start, $lte: range.end },
            status: { $ne: 'cancelled' },
          },
        },
        {
          $group: {
            _id: null,
            totalBills: { $sum: 1 },
            totalGrossWeight: { $sum: '$totalGrossWeight' },
            totalNetWeight: { $sum: '$totalNetWeight' },
            totalProductAmountPaise: { $sum: '$productAmountPaise' },
            totalExpensesPaise: { $sum: '$totalExpensesPaise' },
            totalTransactionAmountPaise: { $sum: '$finalTransactionAmountPaise' },
          },
        },
      ]),
      Payment.aggregate([
        {
          $match: {
            paymentDate: { $gte: range.start, $lte: range.end },
          },
        },
        {
          $group: {
            _id: null,
            totalPaymentsPaise: { $sum: '$amountPaise' },
            paymentCount: { $sum: 1 },
          },
        },
      ]),
      Customer.aggregate([
        { $match: { isActive: true } },
        {
          $group: {
            _id: null,
            totalOutstandingPaise: {
              $sum: { $cond: [{ $gt: ['$currentBalancePaise', 0] }, '$currentBalancePaise', 0] },
            },
            netBalancePaise: { $sum: '$currentBalancePaise' },
          },
        },
      ]),
      Customer.countDocuments({ isActive: true }),
      Bill.countDocuments({ status: 'draft' }),
    ]);

    const bills = billAgg[0] ?? {
      totalBills: 0,
      totalGrossWeight: 0,
      totalNetWeight: 0,
      totalProductAmountPaise: 0,
      totalExpensesPaise: 0,
      totalTransactionAmountPaise: 0,
    };

    const payments = paymentAgg[0] ?? {
      totalPaymentsPaise: 0,
      paymentCount: 0,
    };

    const outstanding = outstandingAgg[0] ?? {
      totalOutstandingPaise: 0,
      netBalancePaise: 0,
    };

    res.json({
      success: true,
      data: {
        range: {
          preset: range.preset,
          label: range.label,
          start: range.start.toISOString(),
          end: range.end.toISOString(),
        },
        metrics: {
          totalBills: bills.totalBills,
          totalGrossWeight: Number(bills.totalGrossWeight.toFixed(3)),
          totalNetWeight: Number(bills.totalNetWeight.toFixed(3)),
          totalProductAmountPaise: bills.totalProductAmountPaise,
          totalExpensesPaise: bills.totalExpensesPaise,
          totalTransactionAmountPaise: bills.totalTransactionAmountPaise,
          paymentsReceivedPaise: payments.totalPaymentsPaise,
          paymentCount: payments.paymentCount,
          totalOutstandingPaise: outstanding.totalOutstandingPaise,
          netCustomerBalancePaise: outstanding.netBalancePaise,
        },
        counts: {
          activeCustomers: customerCount,
          draftBills: draftCount,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}
