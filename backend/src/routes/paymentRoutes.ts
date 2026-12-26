import { Router } from 'express';
import { z } from 'zod';
import { createPayment, deletePayment, listPayments } from '../controllers/paymentController';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();
router.use(authenticate);

const createPaymentSchema = z.object({
  body: z.object({
    customerId: z.string().min(1, 'Select a customer'),
    billId: z.string().optional().or(z.literal('')),
    paymentDate: z.string().min(1, 'Payment date is required'),
    amountPaise: z.number().int().positive('Payment amount must be greater than zero'),
    method: z.enum(['cash', 'upi', 'bank_transfer', 'cheque', 'other']),
    referenceNumber: z.string().trim().max(100).optional().or(z.literal('')),
    description: z.string().trim().max(300).optional().or(z.literal('')),
    clientRequestId: z.string().trim().max(120).optional(),
  }),
});

router.get('/', listPayments);
router.post('/', validate(createPaymentSchema), createPayment);
router.delete('/:id', requireRole('admin'), deletePayment);

export default router;
