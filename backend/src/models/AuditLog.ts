import { Schema, model, Document, Types } from 'mongoose';

export type AuditEntityType =
  | 'Bill'
  | 'Calculation'
  | 'Expense'
  | 'Payment'
  | 'Customer'
  | 'AccountLedger'
  | 'Settings'
  | 'User';

export type AuditAction =
  | 'create'
  | 'update'
  | 'finalize'
  | 'unlock'
  | 'delete'
  | 'payment'
  | 'adjust'
  | 'login';

export interface IAuditLog extends Document {
  entityType: AuditEntityType;
  entityId: string;
  action: AuditAction;
  performedBy?: Types.ObjectId;
  performedByName?: string;
  reason?: string;
  beforeSnapshot?: Record<string, unknown> | null;
  afterSnapshot?: Record<string, unknown> | null;
  ipAddress?: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    entityType: {
      type: String,
      enum: ['Bill', 'Calculation', 'Expense', 'Payment', 'Customer', 'AccountLedger', 'Settings', 'User'],
      required: true,
      index: true,
    },
    entityId: { type: String, required: true, index: true },
    action: {
      type: String,
      enum: ['create', 'update', 'finalize', 'unlock', 'delete', 'payment', 'adjust', 'login'],
      required: true,
    },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    performedByName: { type: String, trim: true },
    reason: { type: String, trim: true, maxlength: 400 },
    beforeSnapshot: { type: Schema.Types.Mixed, default: null },
    afterSnapshot: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });

export const AuditLog = model<IAuditLog>('AuditLog', auditLogSchema);
