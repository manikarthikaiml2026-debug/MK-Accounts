import { Schema, model, Document, Types } from 'mongoose';

export interface IBillItem extends Document {
  billId: Types.ObjectId;
  serialNumber: number;
  particulars: string;
  count?: string;
  boxes: number;
  boxWeight?: number;
  totalWeight: number;
  isManualTotalWeight: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const billItemSchema = new Schema<IBillItem>(
  {
    billId: { type: Schema.Types.ObjectId, ref: 'Bill', required: true, index: true },
    serialNumber: { type: Number, required: true, min: 1 },
    particulars: { type: String, required: true, trim: true, maxlength: 120 },
    count: { type: String, trim: true, default: '' },
    boxes: { type: Number, required: true, min: 0, default: 0 },
    boxWeight: { type: Number, min: 0 },
    totalWeight: { type: Number, required: true, min: 0 },
    isManualTotalWeight: { type: Boolean, default: true },
  },
  { timestamps: true }
);

billItemSchema.index({ billId: 1, serialNumber: 1 });

billItemSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const out = ret as unknown as Record<string, unknown>;
    delete out.__v;
    return out;
  },
});

export const BillItem = model<IBillItem>('BillItem', billItemSchema);
