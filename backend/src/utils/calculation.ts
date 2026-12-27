export type RoundingMode = 'round' | 'ceil' | 'floor' | 'none';
export type ExpenseTreatment = 'add' | 'deduct' | 'separate';

/**
 * Rounds a number to `precision` decimal places using the chosen rounding rule.
 * Uses a tiny epsilon to neutralize IEEE-754 representation artifacts like 1.005 * 100 = 100.49999999.
 */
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

export interface CalculateRowInput {
  grossWeight: number;
  deductionPercent: number;
  ratePaise: number;
  manualNetWeight?: number | null;
  manualAmountPaise?: number | null;
  weightPrecision?: number;
  weightRoundingMode?: RoundingMode;
  amountRoundingMode?: RoundingMode;
}

export interface CalculateRowResult {
  grossWeight: number;
  deductionPercent: number;
  deductionWeight: number;
  autoNetWeight: number;
  netWeight: number;
  isNetWeightAdjusted: boolean;
  ratePaise: number;
  autoAmountPaise: number;
  amountPaise: number;
  isAmountAdjusted: boolean;
}

/**
 * Core weight & amount calculation engine for M.K. Fisheries bills.
 * Supports:
 * - Variable deduction % (default 5%)
 * - Configurable decimal precision & rounding mode
 * - Explicit manual net weight & amount overrides (flagged for auditability)
 */
export function calculateBillRow(input: CalculateRowInput): CalculateRowResult {
  const {
    grossWeight,
    deductionPercent,
    ratePaise,
    manualNetWeight = null,
    manualAmountPaise = null,
    weightPrecision = 1,
    weightRoundingMode = 'round',
    amountRoundingMode = 'floor',
  } = input;

  const rawDeduction = (grossWeight * deductionPercent) / 100;
  const rawNet = grossWeight - rawDeduction;

  const autoNetWeight = applyRounding(rawNet, weightPrecision, weightRoundingMode);
  const deductionWeight = Number((grossWeight - autoNetWeight).toFixed(Math.max(weightPrecision, 3)));

  const hasManualNet =
    manualNetWeight !== null &&
    manualNetWeight !== undefined &&
    Math.abs(manualNetWeight - autoNetWeight) > 1e-9;

  const netWeight = hasManualNet ? Number(manualNetWeight) : autoNetWeight;
  const effectiveDeductionWeight = hasManualNet
    ? Number((grossWeight - netWeight).toFixed(Math.max(weightPrecision, 3)))
    : deductionWeight;

  // Amount in rupees = netWeight * (ratePaise / 100), then apply rupee rounding rule, store as integer paise
  const rawAmountRupees = netWeight * (ratePaise / 100);
  const roundedAmountRupees =
    amountRoundingMode === 'none'
      ? Number(rawAmountRupees.toFixed(2))
      : applyRounding(rawAmountRupees, 0, amountRoundingMode);

  const autoAmountPaise = Math.round(roundedAmountRupees * 100);

  const hasManualAmount =
    manualAmountPaise !== null &&
    manualAmountPaise !== undefined &&
    manualAmountPaise !== autoAmountPaise;

  const amountPaise = hasManualAmount ? Math.round(manualAmountPaise) : autoAmountPaise;

  return {
    grossWeight,
    deductionPercent,
    deductionWeight: effectiveDeductionWeight,
    autoNetWeight,
    netWeight,
    isNetWeightAdjusted: hasManualNet,
    ratePaise,
    autoAmountPaise,
    amountPaise,
    isAmountAdjusted: hasManualAmount,
  };
}

/**
 * Computes final transaction amount from product amount, expenses, selected treatment,
 * and optional Farmer Cutting (always deducted after product + expenses).
 * Example: ₹5,00,000 + ₹15,000 (expenses) − ₹3,000 (farmer cutting) = ₹5,12,000.
 */
export function applyExpenseTreatment(
  productAmountPaise: number,
  totalExpensesPaise: number,
  treatment: ExpenseTreatment,
  farmerCuttingPaise = 0
): number {
  let subtotal: number;
  switch (treatment) {
    case 'add':
      subtotal = productAmountPaise + totalExpensesPaise;
      break;
    case 'deduct':
      subtotal = productAmountPaise - totalExpensesPaise;
      break;
    case 'separate':
    default:
      subtotal = productAmountPaise;
      break;
  }
  const cutting = Math.max(0, Math.round(Number(farmerCuttingPaise) || 0));
  return subtotal - cutting;
}

/**
 * Computes closing customer balance using the ledger formula:
 * Closing Balance = Opening Balance + Today's Transaction + Interest/Adjustments - Payments Received
 */
export function calculateClosingBalance(params: {
  openingBalancePaise: number;
  transactionAmountPaise: number;
  interestAndAdjustmentsPaise: number;
  paymentsReceivedPaise: number;
}): number {
  return (
    params.openingBalancePaise +
    params.transactionAmountPaise +
    params.interestAndAdjustmentsPaise -
    params.paymentsReceivedPaise
  );
}
