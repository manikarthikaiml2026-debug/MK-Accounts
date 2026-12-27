import { Schema, model, Document, Types } from 'mongoose';
import type { ExpenseTreatment } from '../utils/calculation';

export type BillStatus = 'draft' | 'page1_saved' | 'calculated' | 'finalized' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export interface IBill extends Document {
  billNumber: string;
  billDate: Date;
  customerId: Types.ObjectId;
  customerNameSnapshot: string;
  vehicleNumber: string;
  driverName?: string;
  driverMobile?: string;

  // Aggregated totals updated atomically by Pages 1, 2, 3
  totalBoxes: number;
  totalGrossWeight: number;
  totalDeductionWeight: number;
  totalNetWeight: number;
  productAmountPaise: number;
  totalExpensesPaise: number;
  expenseTreatment: ExpenseTreatment;
  farmerCuttingPaise: number;
  finalTransactionAmountPaise: number;
  paidAmountPaise: number;
  paymentStatus: PaymentStatus;

  status: BillStatus;
  isLocked: boolean;
  finalizedAt?: Date;
  finalizedBy?: Types.ObjectId;
  remarks?: string;

  // Idempotency key for safe offline sync / duplicate prevention
  clientRequestId?: string;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const billSchema = new Schema<IBill>(
  {
    billNumber: { type: String, required: true, trim: true, uppercase: true, unique: true },
    billDate: { type: Date, required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    customerNameSnapshot: { type: String, required: true, trim: true },
    vehicleNumber: { type: String, required: true, trim: true, uppercase: true, index: true },
    driverName: { type: String, trim: true, default: '' },
    driverMobile: { type: String, trim: true, default: '' },

    totalBoxes: { type: Number, default: 0, min: 0 },
    totalGrossWeight: { type: Number, default: 0, min: 0 },
    totalDeductionWeight: { type: Number, default: 0, min: 0 },
    totalNetWeight: { type: Number, default: 0, min: 0 },
    productAmountPaise: { type: Number, default: 0, validate: Number.isInteger },
    totalExpensesPaise: { type: Number, default: 0, validate: Number.isInteger },
    expenseTreatment: {
      type: String,
      enum: ['add', 'deduct', 'separate'],
      default: 'add',
    },
    farmerCuttingPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    finalTransactionAmountPaise: { type: Number, default: 0, validate: Number.isInteger },
    paidAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'partial', 'paid'],
      default: 'unpaid',
      index: true,
    },

    status: {
      type: String,
      enum: ['draft', 'page1_saved', 'calculated', 'finalized', 'cancelled'],
      default: 'draft',
      index: true,
    },
    isLocked: { type: Boolean, default: false },
    finalizedAt: { type: Date },
    finalizedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    remarks: { type: String, trim: true, maxlength: 500 },

    clientRequestId: { type: String, trim: true, sparse: true, unique: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

billSchema.index({ customerId: 1, billDate: -1 });
billSchema.index({ status: 1, billDate: -1 });

billSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const out = ret as unknown as Record<string, unknown>;
    delete out.__v;
    return out;
  },
});

export const Bill = model<IBill>('Bill', billSchema);
