import { Schema, model, Document, Types } from 'mongoose';

export type LedgerEntryType =
  | 'opening'
  | 'bill'
  | 'payment'
  | 'interest'
  | 'adjustment'
  | 'reversal';

export interface IAccountLedger extends Document {
  customerId: Types.ObjectId;
  entryDate: Date;
  entryType: LedgerEntryType;
  billId?: Types.ObjectId;
  paymentId?: Types.ObjectId;
  description: string;
  reason?: string;
  debitPaise: number;
  creditPaise: number;
  balanceAfterPaise: number;
  sequence: number;
  isReversal: boolean;
  reversedEntryId?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const accountLedgerSchema = new Schema<IAccountLedger>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    entryDate: { type: Date, required: true, index: true },
    entryType: {
      type: String,
      enum: ['opening', 'bill', 'payment', 'interest', 'adjustment', 'reversal'],
      required: true,
    },
    billId: { type: Schema.Types.ObjectId, ref: 'Bill' },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    reason: { type: String, trim: true, maxlength: 300 },
    debitPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    creditPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    balanceAfterPaise: { type: Number, required: true, validate: Number.isInteger },
    sequence: { type: Number, required: true, default: 1 },
    isReversal: { type: Boolean, default: false },
    reversedEntryId: { type: Schema.Types.ObjectId, ref: 'AccountLedger' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

accountLedgerSchema.index({ customerId: 1, entryDate: 1, sequence: 1 });
// Prevent duplicate non-reversal bill postings
accountLedgerSchema.index(
  { billId: 1, entryType: 1 },
  {
    unique: true,
    partialFilterExpression: {
      billId: { $exists: true },
      entryType: 'bill',
      isReversal: false,
    },
  }
);
// Prevent duplicate non-reversal payment postings
accountLedgerSchema.index(
  { paymentId: 1, entryType: 1 },
  {
    unique: true,
    partialFilterExpression: {
      paymentId: { $exists: true },
      entryType: 'payment',
      isReversal: false,
    },
  }
);

accountLedgerSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const out = ret as unknown as Record<string, unknown>;
    delete out.__v;
    return out;
  },
});

export const AccountLedger = model<IAccountLedger>('AccountLedger', accountLedgerSchema);
