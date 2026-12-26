import { AuditLog, type AuditAction, type AuditEntityType } from '../models';
import type { AuthUser } from '../middleware/auth';

interface LogAuditParams {
  entityType: AuditEntityType;
  entityId: string;
  action: AuditAction;
  actor?: AuthUser;
  reason?: string;
  beforeSnapshot?: Record<string, unknown> | null;
  afterSnapshot?: Record<string, unknown> | null;
  ipAddress?: string;
}

export async function logAudit(params: LogAuditParams): Promise<void> {
  try {
    await AuditLog.create({
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      performedBy: params.actor?.id,
      performedByName: params.actor?.name,
      reason: params.reason,
      beforeSnapshot: params.beforeSnapshot ?? null,
      afterSnapshot: params.afterSnapshot ?? null,
      ipAddress: params.ipAddress,
    });
  } catch (err) {
    // Do not crash primary flow if audit write fails, but log prominently
    console.error('⚠️ Failed to write audit log:', err);
  }
}
