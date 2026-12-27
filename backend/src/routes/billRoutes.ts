import { Router } from 'express';
import { z } from 'zod';
import {
  createBill,
  deleteOrCancelBill,
  duplicateBill,
  finalizeBill,
  getBillById,
  getNextBillNumber,
  listBills,
  saveCalculation,
  saveExpenses,
  toggleBillLock,
  updateBill,
} from '../controllers/billController';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();
router.use(authenticate);

const billItemSchema = z.object({
  particulars: z.string().trim().min(1, 'Particulars name is required'),
  count: z.string().trim().max(40).optional().or(z.literal('')),
  boxes: z.number().min(0, 'Boxes cannot be negative'),
  boxWeight: z.number().min(0).nullable().optional(),
  totalWeight: z.number().min(0).nullable().optional(),
});

const createBillSchema = z.object({
  body: z.object({
    billNumber: z.string().trim().max(40).optional(),
    billDate: z.string().min(1, 'Date is required'),
    customerId: z.string().min(1, 'Please select a customer'),
    vehicleNumber: z.string().trim().min(2, 'Vehicle number is required').max(30),
    driverName: z.string().trim().max(100).optional().or(z.literal('')),
    driverMobile: z.string().trim().max(20).optional().or(z.literal('')),
    items: z.array(billItemSchema).min(1, 'Add at least one particulars row'),
    remarks: z.string().trim().max(500).optional().or(z.literal('')),
    status: z.enum(['draft', 'page1_saved']).optional(),
    clientRequestId: z.string().trim().max(120).optional(),
  }),
});

const calculationSchema = z.object({
  body: z.object({
    defaultDeductionPercent: z.number().min(0).max(100).optional(),
    weightPrecision: z.number().int().min(0).max(3).optional(),
    weightRoundingMode: z.enum(['round', 'ceil', 'floor', 'none']).optional(),
    amountRoundingMode: z.enum(['round', 'ceil', 'floor', 'none']).optional(),
    reason: z.string().trim().max(250).optional(),
    rows: z
      .array(
        z.object({
          billItemId: z.string().optional(),
          particulars: z.string().trim().min(1),
          grossWeight: z.number().min(0),
          deductionPercent: z.number().min(0).max(100).optional(),
          manualNetWeight: z.number().min(0).nullable().optional(),
          adjustmentNote: z.string().trim().max(200).optional(),
          ratePaise: z.number().int().min(0),
          manualAmountPaise: z.number().int().min(0).nullable().optional(),
        })
      )
      .min(1, 'At least one calculation row is required'),
  }),
});

const expensesSchema = z.object({
  body: z.object({
    expenseTreatment: z.enum(['add', 'deduct', 'separate']),
    farmerCuttingPaise: z.number().int().min(0).optional(),
    reason: z.string().trim().max(250).optional(),
    expenses: z.array(
      z.object({
        category: z.enum(['ice', 'packing_boys', 'gumasta', 'vehicle', 'additional']),
        name: z.string().trim().min(1, 'Expense name is required').max(120),
        quantity: z.number().min(0).nullable().optional(),
        ratePaise: z.number().int().min(0).nullable().optional(),
        amountPaise: z.number().int().min(0).nullable().optional(),
        description: z.string().trim().max(300).optional().or(z.literal('')),
        isFixed: z.boolean().optional(),
      })
    ),
  }),
});

router.get('/next-number', getNextBillNumber);
router.get('/', listBills);
router.post('/', validate(createBillSchema), createBill);
router.get('/:id', getBillById);
router.put('/:id', updateBill);
router.put('/:id/calculation', validate(calculationSchema), saveCalculation);
router.put('/:id/expenses', validate(expensesSchema), saveExpenses);
router.post('/:id/finalize', finalizeBill);
router.post('/:id/lock', requireRole('admin'), toggleBillLock);
router.post('/:id/duplicate', duplicateBill);
router.delete('/:id', requireRole('admin'), deleteOrCancelBill);

export default router;
