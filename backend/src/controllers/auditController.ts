import { Response, NextFunction } from 'express';
import { AuditLog, User } from '../models';
import type { AuthRequest } from '../middleware/auth';

/**
 * GET /api/audit-logs?entityType=&performedBy=&search=&limit=100
 * Returns chronological activity logs showing who made each change and when.
 */
export async function listAuditLogs(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType.trim() : '';
    const performedBy = typeof req.query.performedBy === 'string' ? req.query.performedBy.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const rawLimit = Number(req.query.limit ?? 100);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.trunc(rawLimit)), 300) : 100;

    const filter: Record<string, unknown> = {};
    if (entityType && entityType !== 'all') {
      filter.entityType = entityType;
    }
    if (performedBy && performedBy !== 'all') {
      filter.performedBy = performedBy;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { performedByName: regex },
        { reason: regex },
        { entityType: regex },
        { action: regex },
        { entityId: regex },
      ];
    }

    const [logs, users] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      User.find({}, { name: 1, phone: 1, email: 1, role: 1, isActive: 1 })
        .sort({ name: 1 })
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        logs: logs.map((entry) => ({
          id: entry._id.toString(),
          entityType: entry.entityType,
          entityId: entry.entityId,
          action: entry.action,
          performedBy: entry.performedBy ? entry.performedBy.toString() : undefined,
          performedByName: entry.performedByName || 'System',
          reason: entry.reason || undefined,
          beforeSnapshot: entry.beforeSnapshot ?? null,
          afterSnapshot: entry.afterSnapshot ?? null,
          createdAt: entry.createdAt,
        })),
        users: users.map((u) => ({
          id: u._id.toString(),
          name: u.name,
          phone: u.phone,
          email: u.email,
          role: u.role,
          isActive: u.isActive,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}
