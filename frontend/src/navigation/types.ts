export type RootStackParamList = {
  Login: undefined;
  Dashboard: undefined;
  BillEntry: { billId?: string } | undefined;
  BillCalculation: { billId: string };
  BillExpenses: { billId: string };
  BillSummary: { billId: string };
  BillHistory: undefined;
  Customers: undefined;
  CustomerLedger: { customerId: string; customerName?: string };
  ExpensesOverview: undefined;
  LogHistory: undefined;
};
