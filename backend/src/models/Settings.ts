import { Schema, model, Document } from 'mongoose';
import type { ExpenseTreatment, RoundingMode } from '../utils/calculation';

export interface ISettings extends Document {
  key: 'global';
  appName: string;
  businessName: string;
  businessSubtitle: string;
  businessAddress: string;
  gstin: string;
  contactPhone: string;
  defaultDeductionPercent: number;
  weightPrecision: number;
  weightRoundingMode: RoundingMode;
  amountRoundingMode: RoundingMode;
  defaultExpenseTreatment: ExpenseTreatment;
  billNumberPrefix: string;
  nextBillSequence: number;
  savedParticulars: string[];
  savedDeductions: number[];
  savedRates: number[];
  defaultExpenseRates: {
    iceRatePaise: number;
    packingBoyRatePaise: number;
  };
  darkModeDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const settingsSchema = new Schema<ISettings>(
  {
    key: { type: String, enum: ['global'], default: 'global', unique: true, required: true },
    appName: { type: String, default: 'Accounts', trim: true, maxlength: 50 },
    businessName: { type: String, default: 'M.K. Fisheries', trim: true, maxlength: 120 },
    businessSubtitle: { type: String, default: 'Unit of M K Enterprises', trim: true, maxlength: 120 },
    businessAddress: { type: String, default: 'KARWAR - 581 301.', trim: true, maxlength: 200 },
    gstin: { type: String, default: '29ANOPB3353L1ZO', trim: true, uppercase: true, maxlength: 25 },
    contactPhone: { type: String, default: '9019411439', trim: true, maxlength: 20 },
    defaultDeductionPercent: { type: Number, default: 5, min: 0, max: 100 },
    weightPrecision: { type: Number, default: 1, min: 0, max: 3 },
    weightRoundingMode: { type: String, enum: ['round', 'ceil', 'floor', 'none'], default: 'round' },
    amountRoundingMode: { type: String, enum: ['round', 'ceil', 'floor', 'none'], default: 'floor' },
    defaultExpenseTreatment: {
      type: String,
      enum: ['add', 'deduct', 'separate'],
      default: 'add',
    },
    billNumberPrefix: { type: String, default: '', trim: true, maxlength: 15 },
    nextBillSequence: { type: Number, default: 1, min: 1 },
    savedParticulars: {
      type: [String],
      default: ['3-5 kg', '1 kg', '½ kg'],
    },
    savedDeductions: {
      type: [Number],
      default: [3, 5, 7, 10],
    },
    savedRates: {
      type: [Number],
      default: [525, 475, 350],
    },
    defaultExpenseRates: {
      iceRatePaise: { type: Number, default: 8000, validate: Number.isInteger },
      packingBoyRatePaise: { type: Number, default: 110000, validate: Number.isInteger },
    },
    darkModeDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

settingsSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const out = ret as unknown as Record<string, unknown>;
    delete out.__v;
    return out;
  },
});

export const Settings = model<ISettings>('Settings', settingsSchema);
