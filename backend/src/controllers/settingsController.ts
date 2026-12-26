import { Request, Response, NextFunction } from 'express';
import { getOrCreateSettings, invalidateSettingsCache } from '../services/settingsService';
import { logAudit } from '../services/auditService';
import type { AuthRequest } from '../middleware/auth';

/**
 * GET /api/settings/public
 * Non-sensitive app branding for the login screen.
 */
export async function getPublicSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const s = await getOrCreateSettings();
    res.json({
      success: true,
      data: {
        appName: s.appName,
        businessName: s.businessName,
        businessSubtitle: s.businessSubtitle,
        businessAddress: s.businessAddress,
        darkModeDefault: s.darkModeDefault,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/settings
 * Full settings for authenticated users.
 */
export async function getSettings(_req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const settings = await getOrCreateSettings();
    res.json({
      success: true,
      data: settings,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/settings (Admin only)
 */
export async function updateSettings(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const settings = await getOrCreateSettings();
    const beforeSnapshot = settings.toJSON() as unknown as Record<string, unknown>;

    const allowedFields = [
      'appName',
      'businessName',
      'businessSubtitle',
      'businessAddress',
      'gstin',
      'contactPhone',
      'defaultDeductionPercent',
      'weightPrecision',
      'weightRoundingMode',
      'amountRoundingMode',
      'defaultExpenseTreatment',
      'billNumberPrefix',
      'nextBillSequence',
      'savedParticulars',
      'savedDeductions',
      'savedRates',
      'defaultExpenseRates',
      'darkModeDefault',
    ] as const;

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        if (field === 'defaultExpenseRates') {
          settings.defaultExpenseRates = {
            iceRatePaise:
              req.body.defaultExpenseRates.iceRatePaise ?? settings.defaultExpenseRates.iceRatePaise,
            packingBoyRatePaise:
              req.body.defaultExpenseRates.packingBoyRatePaise ??
              settings.defaultExpenseRates.packingBoyRatePaise,
          };
        } else {
          (settings as unknown as Record<string, unknown>)[field] = req.body[field];
        }
      }
    }

    await settings.save();
    invalidateSettingsCache();

    await logAudit({
      entityType: 'Settings',
      entityId: settings._id.toString(),
      action: 'update',
      actor: req.user,
      beforeSnapshot,
      afterSnapshot: settings.toJSON() as unknown as Record<string, unknown>,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: settings,
    });
  } catch (err) {
    next(err);
  }
}
