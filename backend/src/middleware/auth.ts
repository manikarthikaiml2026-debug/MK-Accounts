import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User, type UserRole } from '../models';
import { AppError } from '../utils/appError';

export interface AuthUser {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: UserRole;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

interface JwtPayload {
  sub: string;
  role: UserRole;
  tv?: number;
}

// Short 60s in-memory cache per warm serverless instance to eliminate a redundant Atlas round-trip on every API call
const userCacheMap = new Map<string, { user: AuthUser; tokenVersion: number; expiresAt: number }>();
const USER_CACHE_TTL_MS = 60_000;

export function invalidateUserCache(userId: string): void {
  userCacheMap.delete(userId);
}

export function signToken(userId: string, role: UserRole, tokenVersion = 0): string {
  return jwt.sign({ sub: userId, role, tv: tokenVersion }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export async function authenticate(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required. Please log in.', 401, 'AUTH_REQUIRED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Missing authentication token.', 401, 'AUTH_MISSING');
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    const tokenTv = decoded.tv ?? 0;
    const now = Date.now();
    const cached = userCacheMap.get(decoded.sub);

    if (cached && cached.expiresAt > now) {
      if (cached.tokenVersion !== tokenTv) {
        throw new AppError('Session was signed out by admin. Please log in again.', 401, 'TOKEN_REVOKED');
      }
      req.user = cached.user;
      next();
      return;
    }

    const user = await User.findById(decoded.sub).lean();

    if (!user || !user.isActive) {
      userCacheMap.delete(decoded.sub);
      throw new AppError('Account not found or deactivated.', 401, 'AUTH_INVALID');
    }

    const currentTv = user.tokenVersion ?? 0;
    if (currentTv !== tokenTv) {
      userCacheMap.delete(decoded.sub);
      throw new AppError('Session was signed out by admin. Please log in again.', 401, 'TOKEN_REVOKED');
    }

    const authUser: AuthUser = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };
    userCacheMap.set(decoded.sub, {
      user: authUser,
      tokenVersion: currentTv,
      expiresAt: now + USER_CACHE_TTL_MS,
    });
    req.user = authUser;

    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      next(new AppError('Session expired. Please log in again.', 401, 'TOKEN_EXPIRED'));
      return;
    }
    if (err instanceof jwt.JsonWebTokenError) {
      next(new AppError('Invalid authentication token.', 401, 'TOKEN_INVALID'));
      return;
    }
    next(err);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required.', 401, 'AUTH_REQUIRED'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}
