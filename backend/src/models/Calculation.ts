import { Schema, model, Document, Types } from 'mongoose';
import type { RoundingMode } from '../utils/calculation';

export interface ICalculationRow {
  billItemId?: Types.ObjectId;
  serialNumber: number;
  particulars: string;
  grossWeight: number;
  deductionPercent: number;
  deductionWeight: number;
  autoNetWeight: number;
  netWeight: number;
  isNetWeightAdjusted: boolean;
  adjustmentNote?: string;
  ratePaise: number;
  autoAmountPaise: number;
  amountPaise: number;
  isAmountAdjusted: boolean;
}

export interface ICalculation extends Document {
  billId: Types.ObjectId;
  defaultDeductionPercent: number;
  weightPrecision: number;
  weightRoundingMode: RoundingMode;
  amountRoundingMode: RoundingMode;
  rows: ICalculationRow[];
  totalGrossWeight: number;
  totalDeductionWeight: number;
  totalNetWeight: number;
  totalProductAmountPaise: number;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const calculationRowSchema = new Schema<ICalculationRow>(
  {
    billItemId: { type: Schema.Types.ObjectId, ref: 'BillItem' },
    serialNumber: { type: Number, required: true, min: 1 },
    particulars: { type: String, required: true, trim: true },
    grossWeight: { type: Number, required: true, min: 0 },
    deductionPercent: { type: Number, required: true, min: 0, max: 100, default: 5 },
    deductionWeight: { type: Number, required: true, min: 0 },
    autoNetWeight: { type: Number, required: true, min: 0 },
    netWeight: { type: Number, required: true, min: 0 },
    isNetWeightAdjusted: { type: Boolean, default: false },
    adjustmentNote: { type: String, trim: true, maxlength: 200 },
    ratePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    autoAmountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    amountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    isAmountAdjusted: { type: Boolean, default: false },
  },
  { _id: true }
);

const calculationSchema = new Schema<ICalculation>(
  {
    billId: { type: Schema.Types.ObjectId, ref: 'Bill', required: true, unique: true },
    defaultDeductionPercent: { type: Number, default: 5, min: 0, max: 100 },
    weightPrecision: { type: Number, default: 1, min: 0, max: 3 },
    weightRoundingMode: { type: String, enum: ['round', 'ceil', 'floor', 'none'], default: 'round' },
    amountRoundingMode: { type: String, enum: ['round', 'ceil', 'floor', 'none'], default: 'floor' },
    rows: { type: [calculationRowSchema], default: [] },
    totalGrossWeight: { type: Number, default: 0, min: 0 },
    totalDeductionWeight: { type: Number, default: 0, min: 0 },
    totalNetWeight: { type: Number, default: 0, min: 0 },
    totalProductAmountPaise: { type: Number, default: 0, validate: Number.isInteger },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

calculationSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const out = ret as unknown as Record<string, unknown>;
    delete out.__v;
    return out;
  },
});

export const Calculation = model<ICalculation>('Calculation', calculationSchema);
