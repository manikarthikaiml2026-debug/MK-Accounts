import { Router } from 'express';
import {
  exportBackup,
  getExpenseReport,
  getReportSummary,
  resetBusinessData,
} from '../controllers/reportController';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/expenses', getExpenseReport);
router.get('/summary', getReportSummary);
router.get('/backup', requireRole('admin'), exportBackup);
router.post('/reset-data', requireRole('admin'), resetBusinessData);

export default router;
