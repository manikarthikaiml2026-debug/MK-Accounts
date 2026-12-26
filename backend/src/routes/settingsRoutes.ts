import { Router } from 'express';
import { z } from 'zod';
import { getPublicSettings, getSettings, updateSettings } from '../controllers/settingsController';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

const updateSettingsSchema = z.object({
  body: z.object({
    appName: z.string().trim().min(1).max(50).optional(),
    businessName: z.string().trim().min(1).max(120).optional(),
    businessSubtitle: z.string().trim().max(120).optional(),
    businessAddress: z.string().trim().max(200).optional(),
    gstin: z.string().trim().max(25).optional(),
    contactPhone: z.string().trim().max(20).optional(),
    defaultDeductionPercent: z.number().min(0).max(100).optional(),
    weightPrecision: z.number().int().min(0).max(3).optional(),
    weightRoundingMode: z.enum(['round', 'ceil', 'floor', 'none']).optional(),
    amountRoundingMode: z.enum(['round', 'ceil', 'floor', 'none']).optional(),
    defaultExpenseTreatment: z.enum(['add', 'deduct', 'separate']).optional(),
    billNumberPrefix: z.string().trim().max(15).optional(),
    nextBillSequence: z.number().int().min(1).optional(),
    savedParticulars: z.array(z.string().trim().min(1).max(80)).optional(),
    savedDeductions: z.array(z.number().min(0).max(100)).optional(),
    savedRates: z.array(z.number().min(0)).optional(),
    defaultExpenseRates: z
      .object({
        iceRatePaise: z.number().int().min(0).optional(),
        packingBoyRatePaise: z.number().int().min(0).optional(),
      })
      .optional(),
    darkModeDefault: z.boolean().optional(),
  }),
});

router.get('/public', getPublicSettings);
router.get('/', authenticate, getSettings);
router.put('/', authenticate, requireRole('admin'), validate(updateSettingsSchema), updateSettings);

export default router;
