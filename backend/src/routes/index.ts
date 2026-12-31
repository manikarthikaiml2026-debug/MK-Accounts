import { Router } from 'express';
import authRoutes from './authRoutes';
import settingsRoutes from './settingsRoutes';
import dashboardRoutes from './dashboardRoutes';
import customerRoutes from './customerRoutes';
import paymentRoutes from './paymentRoutes';
import billRoutes from './billRoutes';
import reportRoutes from './reportRoutes';
import auditRoutes from './auditRoutes';
import { getDBStatus } from '../config/db';
import { env } from '../config/env';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      appName: env.DEFAULT_APP_NAME,
      businessName: env.DEFAULT_BUSINESS_NAME,
      database: getDBStatus(),
      timestamp: new Date().toISOString(),
    },
  });
});

router.use('/auth', authRoutes);
router.use('/settings', settingsRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/customers', customerRoutes);
router.use('/payments', paymentRoutes);
router.use('/bills', billRoutes);
router.use('/reports', reportRoutes);
router.use('/audit-logs', auditRoutes);

export default router;
