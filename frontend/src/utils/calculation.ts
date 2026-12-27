import type { ExpenseTreatment, RoundingMode } from '../types/api';

export function applyRounding(value: number, precision: number, mode: RoundingMode): number {
  if (!Number.isFinite(value)) return 0;
  if (mode === 'none') return value;
  const factor = Math.pow(10, Math.max(0, precision));
  const scaled = value * factor;
  switch (mode) {
    case 'ceil':
      return Math.ceil(scaled - 1e-9) / factor;
    case 'floor':
      return Math.floor(scaled + 1e-9) / factor;
    case 'round':
    default:
      return Math.round(scaled + 1e-9) / factor;
  }
}

export function previewCalcRow(params: {
  grossWeight: number;
  deductionPercent: number;
  rateRupees: number;
  manualNetWeight?: number | null;
  weightPrecision: number;
  weightRoundingMode: RoundingMode;
  amountRoundingMode: RoundingMode;
}) {
  const {
    grossWeight,
    deductionPercent,
    rateRupees,
    manualNetWeight = null,
    weightPrecision,
    weightRoundingMode,
    amountRoundingMode,
  } = params;

  const autoNetWeight = applyRounding(
    grossWeight - (grossWeight * deductionPercent) / 100,
    weightPrecision,
    weightRoundingMode
  );
  const isNetWeightAdjusted =
    manualNetWeight !== null && Math.abs(manualNetWeight - autoNetWeight) > 1e-9;
  const netWeight = isNetWeightAdjusted ? manualNetWeight! : autoNetWeight;
  const deductionWeight = Number((grossWeight - netWeight).toFixed(Math.max(weightPrecision, 3)));
  const rawRupees = netWeight * rateRupees;
  const roundedRupees =
    amountRoundingMode === 'none'
      ? Number(rawRupees.toFixed(2))
      : applyRounding(rawRupees, 0, amountRoundingMode);
  const amountPaise = Math.round(roundedRupees * 100);

  return {
    deductionWeight,
    autoNetWeight,
    netWeight,
    isNetWeightAdjusted,
    amountPaise,
  };
}

export function applyExpenseTreatment(
  productPaise: number,
  expensesPaise: number,
  treatment: ExpenseTreatment,
  farmerCuttingPaise = 0
): number {
  const subtotal =
    treatment === 'add'
      ? productPaise + expensesPaise
      : treatment === 'deduct'
      ? productPaise - expensesPaise
      : productPaise;
  const cutting = Math.max(0, Math.round(Number(farmerCuttingPaise) || 0));
  return subtotal - cutting;
}

export function rupeesToPaise(val: string | number): number {
  const num = typeof val === 'string' ? Number(val.replace(/,/g, '').trim()) : val;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function paiseToRupeesString(paise: number): string {
  if (!Number.isFinite(paise) || paise === 0) return '';
  const val = paise / 100;
  const str = Number.isInteger(val) ? String(val) : val.toFixed(2);
  const parts = str.split('.');
  const intPart = parts[0];
  const isNeg = intPart.startsWith('-');
  const absInt = isNeg ? intPart.slice(1) : intPart;
  const grouped =
    absInt.length > 3
      ? `${absInt.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${absInt.slice(-3)}`
      : absInt;
  return `${isNeg ? '-' : ''}${grouped}${parts.length > 1 ? `.${parts[1]}` : ''}`;
}

export function makeClientRequestId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
