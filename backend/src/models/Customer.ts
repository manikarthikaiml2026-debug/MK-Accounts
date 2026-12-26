import { Schema, model, Document, Types } from 'mongoose';

export interface ICustomer extends Document {
  name: string;
  code?: string;
  phone?: string;
  address?: string;
  gstin?: string;
  openingBalancePaise: number;
  openingBalanceDate?: Date;
  currentBalancePaise: number;
  defaultDeductionPercent?: number;
  notes?: string;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const customerSchema = new Schema<ICustomer>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140, index: true },
    code: { type: String, trim: true, uppercase: true, sparse: true, unique: true },
    phone: { type: String, trim: true, index: true },
    address: { type: String, trim: true, maxlength: 300 },
    gstin: { type: String, trim: true, uppercase: true },
    openingBalancePaise: { type: Number, default: 0, validate: Number.isInteger },
    openingBalanceDate: { type: Date },
    currentBalancePaise: { type: Number, default: 0, validate: Number.isInteger },
    defaultDeductionPercent: { type: Number, min: 0, max: 100 },
    notes: { type: String, trim: true, maxlength: 500 },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

customerSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const out = ret as unknown as Record<string, unknown>;
    delete out.__v;
    return out;
  },
});

export const Customer = model<ICustomer>('Customer', customerSchema);
