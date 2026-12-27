export type UserRole = 'admin' | 'staff';
export type RoundingMode = 'round' | 'ceil' | 'floor' | 'none';
export type ExpenseTreatment = 'add' | 'deduct' | 'separate';
export type DateRangePreset = 'today' | 'yesterday' | 'week' | 'month' | 'custom';
export type BillStatus = 'draft' | 'page1_saved' | 'calculated' | 'finalized' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid';
export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'other';
export type ExpenseCategory = 'ice' | 'packing_boys' | 'gumasta' | 'vehicle' | 'additional';
export type LedgerEntryType = 'opening' | 'bill' | 'payment' | 'interest' | 'adjustment' | 'reversal';

export interface AuthUser {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: UserRole;
  isActive: boolean;
}

export interface PublicSettings {
  appName: string;
  businessName: string;
  businessSubtitle: string;
  businessAddress: string;
  darkModeDefault: boolean;
}

export interface AppSettings extends PublicSettings {
  _id?: string;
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
}

export interface DashboardSummary {
  range: {
    preset: DateRangePreset;
    label: string;
    start: string;
    end: string;
  };
  metrics: {
    totalBills: number;
    totalGrossWeight: number;
    totalNetWeight: number;
    totalProductAmountPaise: number;
    totalExpensesPaise: number;
    totalTransactionAmountPaise: number;
    paymentsReceivedPaise: number;
    paymentCount: number;
    totalOutstandingPaise: number;
    netCustomerBalancePaise: number;
  };
  counts: {
    activeCustomers: number;
    draftBills: number;
  };
}

export interface CustomerRecord {
  _id: string;
  name: string;
  code?: string;
  phone?: string;
  address?: string;
  gstin?: string;
  openingBalancePaise: number;
  openingBalanceDate?: string;
  currentBalancePaise: number;
  defaultDeductionPercent?: number;
  notes?: string;
  isActive: boolean;
  billCount?: number;
  lastBillDate?: string | null;
}

export interface BillItemRecord {
  _id?: string;
  billId?: string;
  serialNumber: number;
  particulars: string;
  count?: string;
  boxes: number;
  boxWeight?: number;
  totalWeight: number;
  isManualTotalWeight?: boolean;
}

export interface CalculationRowRecord {
  _id?: string;
  billItemId?: string;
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

export interface CalculationRecord {
  _id?: string;
  billId: string;
  defaultDeductionPercent: number;
  weightPrecision: number;
  weightRoundingMode: RoundingMode;
  amountRoundingMode: RoundingMode;
  rows: CalculationRowRecord[];
  totalGrossWeight: number;
  totalDeductionWeight: number;
  totalNetWeight: number;
  totalProductAmountPaise: number;
}

export interface ExpenseRecord {
  _id?: string;
  billId?: string | { _id: string; billNumber: string; billDate: string; customerNameSnapshot: string };
  category: ExpenseCategory;
  name: string;
  quantity?: number;
  ratePaise?: number;
  amountPaise: number;
  description?: string;
  isFixed: boolean;
  sortOrder?: number;
}

export interface BillRecord {
  _id: string;
  billNumber: string;
  billDate: string;
  customerId: string | { _id: string; name: string; phone?: string; address?: string; gstin?: string; currentBalancePaise?: number };
  customerNameSnapshot: string;
  vehicleNumber: string;
  driverName?: string;
  driverMobile?: string;
  totalBoxes: number;
  totalGrossWeight: number;
  totalDeductionWeight: number;
  totalNetWeight: number;
  productAmountPaise: number;
  totalExpensesPaise: number;
  expenseTreatment: ExpenseTreatment;
  farmerCuttingPaise?: number;
  finalTransactionAmountPaise: number;
  paidAmountPaise: number;
  paymentStatus: PaymentStatus;
  status: BillStatus;
  isLocked: boolean;
  remarks?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AccountSummarySnapshot {
  openingBalancePaise: number;
  billAmountPaise: number;
  interestAndAdjustmentsPaise: number;
  paymentsReceivedPaise: number;
  closingBalancePaise: number;
}

export interface AuditLogRecord {
  _id: string;
  entityType: string;
  action: string;
  performedByName?: string;
  reason?: string;
  createdAt: string;
}

export interface FullTransactionPayload {
  bill: BillRecord;
  items: BillItemRecord[];
  calculation: CalculationRecord | null;
  expenses: ExpenseRecord[];
  accountSummary: AccountSummarySnapshot;
  business: {
    appName: string;
    businessName: string;
    businessSubtitle: string;
    businessAddress: string;
    gstin: string;
    contactPhone: string;
  };
  auditLogs: AuditLogRecord[];
}

export interface PaymentRecord {
  _id: string;
  customerId: string | { _id: string; name: string; phone?: string; currentBalancePaise?: number };
  billId?: string | { _id: string; billNumber: string; paymentStatus?: PaymentStatus; paidAmountPaise?: number };
  paymentDate: string;
  amountPaise: number;
  method: PaymentMethod;
  referenceNumber?: string;
  description?: string;
  recordedBy?: { _id: string; name: string };
  createdAt: string;
}

export interface AccountLedgerEntry {
  _id: string;
  entryDate: string;
  entryType: LedgerEntryType;
  description: string;
  reason?: string;
  debitPaise: number;
  creditPaise: number;
  balanceAfterPaise: number;
  billId?: { _id: string; billNumber: string; vehicleNumber?: string; paymentStatus?: PaymentStatus };
  paymentId?: { _id: string; method: PaymentMethod; referenceNumber?: string };
}

export interface CustomerLedgerResponse {
  customer: CustomerRecord;
  summary: {
    openingBalancePaise: number;
    totalBilledPaise: number;
    totalInterestAdjustmentsPaise: number;
    totalPaymentsPaise: number;
    closingBalancePaise: number;
  };
  entries: AccountLedgerEntry[];
  recentBills: BillRecord[];
  recentPayments: PaymentRecord[];
}

export interface ReportSummaryResponse {
  period: 'daily' | 'monthly' | 'yearly';
  label: string;
  start: string;
  end: string;
  totals: {
    billCount: number;
    totalGrossWeight: number;
    totalNetWeight: number;
    productAmountPaise: number;
    totalExpensesPaise: number;
    transactionAmountPaise: number;
    paymentsReceivedPaise: number;
    paymentCount: number;
    outstandingBalancePaise: number;
  };
  trend: Array<{
    bucket: number;
    label: string;
    billCount: number;
    amountPaise: number;
    netWeight: number;
  }>;
  customerBreakdown: Array<{
    _id: string;
    customerName: string;
    billCount: number;
    netWeight: number;
    transactionAmountPaise: number;
  }>;
  expenseBreakdown: Array<{
    category: ExpenseCategory;
    totalAmountPaise: number;
  }>;
  bills: BillRecord[];
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  duplicatePrevented?: boolean;
  error?: {
    message: string;
    code?: string;
    details?: unknown;
  };
}
