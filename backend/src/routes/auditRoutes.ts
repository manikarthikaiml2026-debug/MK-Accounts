import { Router } from 'express';
import { listAuditLogs } from '../controllers/auditController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.get('/', listAuditLogs);

export default router;
