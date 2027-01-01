import { Router } from 'express';
import { z } from 'zod';
import {
  deleteUser,
  forceSignOutUser,
  getAuthStatus,
  setupInitialAdmin,
  listUsers,
  login,
  registerUser,
  getMe,
} from '../controllers/authController';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { authLimiter } from '../middleware/rateLimit';

const router = Router();

const setupSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
      email: z.string().trim().email('Invalid email address').optional().or(z.literal('')),
      phone: z.string().trim().min(10, 'Phone must be at least 10 digits').max(15).optional().or(z.literal('')),
      password: z.string().min(6, 'Password must be at least 6 characters').max(100),
    })
    .refine((data) => Boolean(data.email || data.phone), {
      message: 'Please provide an email address or mobile number.',
    }),
});

const loginSchema = z.object({
  body: z.object({
    identifier: z.string().trim().min(3, 'Enter your email or mobile number'),
    password: z.string().min(1, 'Password is required'),
  }),
});

const registerSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().email().optional().or(z.literal('')),
      phone: z.string().trim().min(10).max(15).optional().or(z.literal('')),
      password: z.string().min(6).max(100),
      role: z.enum(['admin', 'staff']).optional(),
    })
    .refine((data) => Boolean(data.email || data.phone), {
      message: 'Please provide an email address or mobile number.',
    }),
});

router.get('/status', getAuthStatus);
router.post('/setup', authLimiter, validate(setupSchema), setupInitialAdmin);
router.post('/login', authLimiter, validate(loginSchema), login);
router.post('/register', authenticate, requireRole('admin'), validate(registerSchema), registerUser);
router.get('/users', authenticate, requireRole('admin'), listUsers);
router.post('/users/:id/signout', authenticate, requireRole('admin'), forceSignOutUser);
router.delete('/users/:id', authenticate, requireRole('admin'), deleteUser);
router.get('/me', authenticate, getMe);

export default router;
