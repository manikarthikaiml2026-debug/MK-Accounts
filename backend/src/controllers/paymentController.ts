import { Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { AccountLedger, Bill, Customer, Payment } from '../models';
import type { AuthRequest } from '../middleware/auth';
import { AppError } from '../utils/appError';
import { logAudit } from '../services/auditService';
import {
  rebuildCustomerLedger,
  runWithOptionalTransaction,
  syncBillPaymentStatus,
} from '../services/ledgerService';

/**
 * GET /api/payments?customerId=&billId=&method=&from=&to=
 */
export async function listPayments(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.customerId === 'string' && req.query.customerId) {
      filter.customerId = new Types.ObjectId(req.query.customerId);
    }
    if (typeof req.query.billId === 'string' && req.query.billId) {
      filter.billId = new Types.ObjectId(req.query.billId);
    }
    if (typeof req.query.method === 'string' && req.query.method) {
      filter.method = req.query.method;
    }
    if (typeof req.query.from === 'string' || typeof req.query.to === 'string') {
      const df: Record<string, Date> = {};
      if (typeof req.query.from === 'string' && req.query.from) df.$gte = new Date(req.query.from);
      if (typeof req.query.to === 'string' && req.query.to) {
        const end = new Date(req.query.to);
        end.setHours(23, 59, 59, 999);
        df.$lte = end;
      }
      filter.paymentDate = df;
    }

    const payments = await Payment.find(filter)
      .sort({ paymentDate: -1, createdAt: -1 })
      .populate('customerId', 'name phone')
      .populate('billId', 'billNumber')
      .populate('recordedBy', 'name')
      .limit(200)
      .lean();

    res.json({ success: true, data: payments });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/payments
 * Records a payment with duplicate prevention via clientRequestId.
 * Automatically posts to AccountLedger and updates Customer balance + Bill paymentStatus.
 */
export async function createPayment(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const {
      customerId,
      billId,
      paymentDate,
      amountPaise,
      method,
      referenceNumber,
      description,
      clientRequestId,
    } = req.body;

    // Idempotency check
    if (clientRequestId) {
      const existing = await Payment.findOne({ clientRequestId })
        .populate('customerId', 'name currentBalancePaise')
        .lean();
      if (existing) {
        res.status(200).json({ success: true, data: existing, duplicatePrevented: true });
        return;
      }
    }

    const customer = await Customer.findById(customerId);
    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    }

    let linkedBill = null;
    if (billId) {
      linkedBill = await Bill.findById(billId);
      if (!linkedBill) {
        throw new AppError('Referenced bill not found.', 404, 'BILL_NOT_FOUND');
      }
    }

    const roundedAmount = Math.round(amountPaise);
    const pDate = new Date(paymentDate);

    // Extra duplicate check within 60s when client didn't supply clientRequestId
    if (!clientRequestId && referenceNumber) {
      const dupRef = await Payment.findOne({
        customerId: customer._id,
        referenceNumber: referenceNumber.trim(),
        amountPaise: roundedAmount,
      });
      if (dupRef) {
        throw new AppError(
          'A payment with the same customer, reference number, and amount already exists.',
          409,
          'DUPLICATE_PAYMENT'
        );
      }
    }

    const created = await runWithOptionalTransaction(async (session) => {
      const [payment] = await Payment.create(
        [
          {
            customerId: customer._id,
            billId: linkedBill?._id,
            paymentDate: pDate,
            amountPaise: roundedAmount,
            method,
            referenceNumber: referenceNumber || undefined,
            description: description || undefined,
            clientRequestId: clientRequestId || undefined,
            recordedBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
          },
        ],
        { session: session ?? undefined }
      );

      const methodLabel = method.replace('_', ' ').toUpperCase();
      const descParts = [`Payment (${methodLabel})`];
      if (linkedBill) descParts.push(`Bill #${linkedBill.billNumber}`);
      if (referenceNumber) descParts.push(`Ref: ${referenceNumber}`);
      if (description) descParts.push(description);

      const count = await AccountLedger.countDocuments({ customerId: customer._id }).session(
        session ?? null
      );

      await AccountLedger.create(
        [
          {
            customerId: customer._id,
            entryDate: pDate,
            entryType: 'payment',
            paymentId: payment._id,
            billId: linkedBill?._id,
            description: descParts.join(' · ').slice(0, 300),
            debitPaise: 0,
            creditPaise: roundedAmount,
            balanceAfterPaise: customer.currentBalancePaise,
            sequence: count + 1,
            createdBy: req.user ? new Types.ObjectId(req.user.id) : undefined,
          },
        ],
        { session: session ?? undefined }
      );

      await rebuildCustomerLedger(customer._id, session);
      return payment;
    });

    await syncBillPaymentStatus(linkedBill?._id);

    await logAudit({
      entityType: 'Payment',
      entityId: created._id.toString(),
      action: 'payment',
      actor: req.user,
      afterSnapshot: created.toJSON() as unknown as Record<string, unknown>,
      ipAddress: req.ip,
    });

    const populated = await Payment.findById(created._id)
      .populate('customerId', 'name phone currentBalancePaise')
      .populate('billId', 'billNumber paymentStatus paidAmountPaise')
      .lean();

    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/payments/:id (Admin only)
 */
export async function deletePayment(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      throw new AppError('Payment not found.', 404, 'PAYMENT_NOT_FOUND');
    }

    const beforeSnapshot = payment.toJSON() as unknown as Record<string, unknown>;
    const customerId = payment.customerId;
    const billId = payment.billId;

    await runWithOptionalTransaction(async (session) => {
      await AccountLedger.deleteMany({ paymentId: payment._id }).session(session ?? null);
      await Payment.deleteOne({ _id: payment._id }).session(session ?? null);
      await rebuildCustomerLedger(customerId, session);
    });

    await syncBillPaymentStatus(billId);

    await logAudit({
      entityType: 'Payment',
      entityId: payment._id.toString(),
      action: 'delete',
      actor: req.user,
      reason: typeof req.body?.reason === 'string' ? req.body.reason : 'Deleted by admin',
      beforeSnapshot,
      ipAddress: req.ip,
    });

    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
}
