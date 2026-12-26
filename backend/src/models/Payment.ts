import { Schema, model, Document, Types } from 'mongoose';

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'other';

export interface IPayment extends Document {
  customerId: Types.ObjectId;
  billId?: Types.ObjectId;
  paymentDate: Date;
  amountPaise: number;
  method: PaymentMethod;
  referenceNumber?: string;
  description?: string;
  clientRequestId?: string;
  recordedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    billId: { type: Schema.Types.ObjectId, ref: 'Bill', index: true },
    paymentDate: { type: Date, required: true, index: true },
    amountPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
    method: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'cheque', 'other'],
      required: true,
      default: 'cash',
    },
    referenceNumber: { type: String, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 300 },
    clientRequestId: { type: String, trim: true, sparse: true, unique: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

paymentSchema.index({ customerId: 1, paymentDate: -1 });

paymentSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const out = ret as unknown as Record<string, unknown>;
    delete out.__v;
    return out;
  },
});

export const Payment = model<IPayment>('Payment', paymentSchema);
