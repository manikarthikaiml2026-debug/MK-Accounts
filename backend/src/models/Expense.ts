import { Schema, model, Document, Types } from 'mongoose';

export type ExpenseCategory = 'ice' | 'packing_boys' | 'gumasta' | 'vehicle' | 'additional';

export interface IExpense extends Document {
  billId: Types.ObjectId;
  category: ExpenseCategory;
  name: string;
  quantity?: number;
  ratePaise?: number;
  amountPaise: number;
  description?: string;
  isFixed: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const expenseSchema = new Schema<IExpense>(
  {
    billId: { type: Schema.Types.ObjectId, ref: 'Bill', required: true, index: true },
    category: {
      type: String,
      enum: ['ice', 'packing_boys', 'gumasta', 'vehicle', 'additional'],
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    quantity: { type: Number, min: 0 },
    ratePaise: { type: Number, min: 0, validate: (v: number | undefined) => v === undefined || Number.isInteger(v) },
    amountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    description: { type: String, trim: true, maxlength: 300 },
    isFixed: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 10 },
  },
  { timestamps: true }
);

expenseSchema.index({ billId: 1, sortOrder: 1 });

expenseSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const out = ret as unknown as Record<string, unknown>;
    delete out.__v;
    return out;
  },
});

export const Expense = model<IExpense>('Expense', expenseSchema);
