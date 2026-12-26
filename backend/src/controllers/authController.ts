import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models';
import { AppError } from '../utils/appError';
import { signToken, type AuthRequest } from '../middleware/auth';
import { logAudit } from '../services/auditService';

/**
 * GET /api/auth/status
 * Lets the mobile app know whether first-time admin setup is needed.
 */
export async function getAuthStatus(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userCount = await User.countDocuments();
    res.json({
      success: true,
      data: {
        needsSetup: userCount === 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/setup
 * Creates the very first admin account ONLY when the users collection is empty.
 */
export async function setupInitialAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existingCount = await User.countDocuments();
    if (existingCount > 0) {
      throw new AppError(
        'Initial setup is already complete. Please sign in with your account.',
        409,
        'SETUP_ALREADY_COMPLETE'
      );
    }

    const { name, email, phone, password } = req.body;
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name,
      email: email || undefined,
      phone: phone || undefined,
      passwordHash,
      role: 'admin',
      isActive: true,
      lastLoginAt: new Date(),
    });

    const token = signToken(user._id.toString(), user.role);

    await logAudit({
      entityType: 'User',
      entityId: user._id.toString(),
      action: 'create',
      actor: { id: user._id.toString(), name: user.name, email: user.email, phone: user.phone, role: user.role },
      reason: 'Initial admin setup',
      afterSnapshot: { name: user.name, email: user.email, phone: user.phone, role: user.role },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: {
        token,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          isActive: user.isActive,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/login
 * Accepts email OR mobile number as `identifier`.
 */
export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { identifier, password } = req.body as { identifier: string; password: string };
    const normalized = identifier.trim();
    const isEmail = normalized.includes('@');

    const query = isEmail ? { email: normalized.toLowerCase() } : { phone: normalized };
    const user = await User.findOne(query).select('+passwordHash');

    if (!user || !user.isActive) {
      throw new AppError('Invalid credentials or inactive account.', 401, 'INVALID_CREDENTIALS');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw new AppError('Invalid credentials or inactive account.', 401, 'INVALID_CREDENTIALS');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user._id.toString(), user.role);

    await logAudit({
      entityType: 'User',
      entityId: user._id.toString(),
      action: 'login',
      actor: { id: user._id.toString(), name: user.name, email: user.email, phone: user.phone, role: user.role },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          isActive: user.isActive,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/register (Admin only)
 */
export async function registerUser(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, email, phone, password, role } = req.body;
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name,
      email: email || undefined,
      phone: phone || undefined,
      passwordHash,
      role: role ?? 'staff',
      isActive: true,
    });

    await logAudit({
      entityType: 'User',
      entityId: user._id.toString(),
      action: 'create',
      actor: req.user,
      afterSnapshot: { name: user.name, email: user.email, phone: user.phone, role: user.role },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          isActive: user.isActive,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/auth/me
 */
export async function getMe(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
    }
    res.json({
      success: true,
      data: { user: req.user },
    });
  } catch (err) {
    next(err);
  }
}
