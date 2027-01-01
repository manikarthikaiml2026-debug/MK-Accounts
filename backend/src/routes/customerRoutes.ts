import { Router } from 'express';
import { z } from 'zod';
import {
  addLedgerAdjustment,
  createCustomer,
  deleteCustomer,
  getCustomerById,
  getCustomerLedger,
  listCustomers,
  updateCustomer,
} from '../controllers/customerController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();
router.use(authenticate);

const createCustomerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'Customer name is required').max(140),
    code: z.string().trim().max(30).optional().or(z.literal('')),
    phone: z.string().trim().max(20).optional().or(z.literal('')),
    address: z.string().trim().max(300).optional().or(z.literal('')),
    gstin: z.string().trim().max(25).optional().or(z.literal('')),
    openingBalancePaise: z.number().int().optional(),
    openingBalanceDate: z.string().optional(),
    defaultDeductionPercent: z.number().min(0).max(100).optional(),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
  }),
});

const adjustmentSchema = z.object({
  body: z.object({
    entryType: z.enum(['interest', 'adjustment']),
    direction: z.enum(['debit', 'credit']),
    amountPaise: z.number().int().positive('Amount must be greater than zero'),
    entryDate: z.string().min(1, 'Date is required'),
    description: z.string().trim().min(2, 'Description is required').max(250),
    reason: z.string().trim().min(3, 'Please provide a reason for this entry').max(300),
    billId: z.string().optional().or(z.literal('')),
  }),
});

router.get('/', listCustomers);
router.post('/', validate(createCustomerSchema), createCustomer);
router.get('/:id', getCustomerById);
router.put('/:id', updateCustomer);
router.delete('/:id', deleteCustomer);
router.get('/:id/ledger', getCustomerLedger);
router.post('/:id/ledger/adjustment', validate(adjustmentSchema), addLedgerAdjustment);

export default router;
