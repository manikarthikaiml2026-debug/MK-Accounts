import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { ExpenseTreatment, FullTransactionPayload } from '../types/api';
import { formatDisplayDate, formatINR } from '../utils/format';
import { APP_LOGO } from './AnimatedLoader';

interface Props {
  data: FullTransactionPayload;
}

function expenseLabel(t: ExpenseTreatment): string {
  if (t === 'deduct') return 'Less: Total Expenses';
  if (t === 'add') return 'Add: Total Expenses';
  return 'Expenses (Separate)';
}

function expenseAmount(paise: number, t: ExpenseTreatment): string {
  if (t === 'deduct') return `−${formatINR(paise)}`;
  if (t === 'add') return `+${formatINR(paise)}`;
  return formatINR(paise);
}

/**
 * Fixed-width (420pt -> captured at 3x = 1260px wide PNG) executive visual statement card
 * for native Android/iOS WhatsApp image sharing via react-native-view-shot.
 */
export const TransactionShareCard = React.forwardRef<View, Props>(({ data }, ref) => {
  const { bill, items, calculation, expenses, accountSummary, business } = data;
  const visibleExpenses = expenses.filter((e) => e.amountPaise > 0);
  const calcRows = calculation?.rows ?? [];

  const farmerCuttingPaise = Math.max(0, bill.farmerCuttingPaise || 0);
  const todayAmt = accountSummary.billAmountPaise || bill.finalTransactionAmountPaise;
  const subtotalBeforeCutting = todayAmt + farmerCuttingPaise;
  const totalBalance = accountSummary.openingBalancePaise + todayAmt;
  const remainingBalance = totalBalance - accountSummary.paymentsReceivedPaise;

  return (
    <View ref={ref} collapsable={false} style={styles.sheet}>
      {/* Executive Navy Header */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Text style={styles.metaText}>GSTIN: {business.gstin || '37AQFPM9201L1ZK'}</Text>
          <Text style={styles.metaText}>
            {business.contactPhone ? `MOB: ${business.contactPhone}` : `BILL #${bill.billNumber}`}
          </Text>
        </View>
        <View style={styles.brandRow}>
          <View style={styles.logoWrap}>
            <Image source={APP_LOGO} style={styles.logo} resizeMode="cover" fadeDuration={0} />
          </View>
          <View style={styles.brandText}>
            <Text style={styles.brandName} numberOfLines={1}>
              {business.businessName.toUpperCase()}
            </Text>
            <Text style={styles.brandSub}>BILL OF SUPPLY • ACCOUNT STATEMENT</Text>
          </View>
        </View>
      </View>
      <View style={styles.goldBar} />

      <View style={styles.body}>
        {/* 2x2 Bill Details Box */}
        <View style={styles.metaGrid}>
          <View style={[styles.metaRow, styles.metaRowBorder]}>
            <View style={[styles.metaCell, styles.metaCellBorder]}>
              <Text style={styles.metaLbl}>BILL NUMBER</Text>
              <Text style={styles.metaVal}>#{bill.billNumber}</Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.metaLbl}>BILL DATE</Text>
              <Text style={styles.metaVal}>{formatDisplayDate(bill.billDate)}</Text>
            </View>
          </View>
          <View style={styles.metaRow}>
            <View style={[styles.metaCell, styles.metaCellBorder]}>
              <Text style={styles.metaLbl}>CUSTOMER (TO)</Text>
              <Text style={styles.metaVal} numberOfLines={1}>
                {bill.customerNameSnapshot}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.metaLbl}>VEHICLE NUMBER</Text>
              <Text style={styles.metaVal} numberOfLines={1}>
                {bill.vehicleNumber}
              </Text>
            </View>
          </View>
        </View>

        {/* 1. Particulars */}
        <SectionTitle title="1. PARTICULARS" />
        <View style={styles.tableHeader}>
          <Text style={[styles.th, { width: 24 }]}>SL</Text>
          <Text style={[styles.th, { flex: 1 }]}>PARTICULARS</Text>
          <Text style={[styles.th, styles.right, { width: 42 }]}>BOXES</Text>
          <Text style={[styles.th, styles.right, { width: 64 }]}>TOTAL WT</Text>
        </View>
        {items.length === 0 ? (
          <View style={styles.row}>
            <Text style={styles.emptyText}>No particulars entered</Text>
          </View>
        ) : (
          items.map((it, i) => (
            <View key={it._id || i} style={[styles.row, i % 2 === 1 && styles.rowAlt]}>
              <Text style={[styles.td, styles.muted, { width: 24 }]}>{it.serialNumber}</Text>
              <Text style={[styles.td, styles.bold, { flex: 1 }]} numberOfLines={1}>
                {it.particulars}
                {it.count ? ` (${it.count})` : ''}
              </Text>
              <Text style={[styles.td, styles.right, { width: 42 }]}>{it.boxes}</Text>
              <Text style={[styles.td, styles.bold, styles.right, { width: 64 }]}>
                {it.totalWeight.toFixed(1)} kg
              </Text>
            </View>
          ))
        )}
        <View style={styles.subtotalRow}>
          <Text style={styles.subtotalLbl}>TOTAL BOXES: {bill.totalBoxes}</Text>
          <Text style={styles.subtotalVal}>{bill.totalGrossWeight.toFixed(1)} kg</Text>
        </View>

        {/* 2. Weight & Amount Calculation */}
        <SectionTitle title="2. WEIGHT & AMOUNT CALCULATION" />
        <View style={styles.tableHeader}>
          <Text style={[styles.th, { flex: 1.3 }]}>ITEM</Text>
          <Text style={[styles.th, styles.right, { width: 46 }]}>GROSS</Text>
          <Text style={[styles.th, styles.right, { width: 32 }]}>DED</Text>
          <Text style={[styles.th, styles.right, { width: 46 }]}>NET</Text>
          <Text style={[styles.th, styles.right, { width: 46 }]}>RATE</Text>
          <Text style={[styles.th, styles.right, { width: 72 }]}>AMOUNT</Text>
        </View>
        {calcRows.length === 0 ? (
          <View style={styles.row}>
            <Text style={styles.emptyText}>Calculation pending</Text>
          </View>
        ) : (
          calcRows.map((r, i) => (
            <View key={r._id || i} style={[styles.row, i % 2 === 1 && styles.rowAlt]}>
              <Text style={[styles.td, styles.bold, { flex: 1.3 }]} numberOfLines={1}>
                {r.particulars}
              </Text>
              <Text style={[styles.td, styles.right, { width: 46 }]}>{r.grossWeight.toFixed(1)}</Text>
              <Text style={[styles.td, styles.right, { width: 32 }]}>{r.deductionPercent}%</Text>
              <Text style={[styles.td, styles.bold, styles.right, { width: 46 }]}>
                {r.netWeight.toFixed(1)}
              </Text>
              <Text style={[styles.td, styles.right, { width: 46 }]}>{formatINR(r.ratePaise)}</Text>
              <Text style={[styles.td, styles.bold, styles.right, styles.navy, { width: 72 }]}>
                {formatINR(r.amountPaise)}
              </Text>
            </View>
          ))
        )}
        <View style={styles.subtotalRow}>
          <Text style={styles.subtotalLbl}>PRODUCT AMOUNT</Text>
          <Text style={styles.subtotalVal}>{formatINR(bill.productAmountPaise)}</Text>
        </View>

        {/* 3. Expense Breakdown */}
        <SectionTitle title="3. EXPENSE BREAKDOWN" />
        <View style={styles.tableHeader}>
          <Text style={[styles.th, { width: 112 }]}>EXPENSE</Text>
          <Text style={[styles.th, { flex: 1 }]}>DETAILS</Text>
          <Text style={[styles.th, styles.right, { width: 78 }]}>AMOUNT</Text>
        </View>
        {visibleExpenses.length === 0 ? (
          <View style={styles.row}>
            <Text style={styles.emptyText}>No expenses recorded</Text>
          </View>
        ) : (
          visibleExpenses.map((e, i) => {
            const detail =
              e.quantity && e.ratePaise ? `${e.quantity} × ${formatINR(e.ratePaise)}` : e.description || 'Manual';
            return (
              <View key={e._id || i} style={[styles.row, i % 2 === 1 && styles.rowAlt]}>
                <Text style={[styles.td, styles.bold, { width: 112 }]} numberOfLines={1}>
                  {e.name}
                </Text>
                <Text style={[styles.td, styles.muted, { flex: 1 }]} numberOfLines={1}>
                  {detail}
                </Text>
                <Text style={[styles.td, styles.bold, styles.right, { width: 78 }]}>
                  {formatINR(e.amountPaise)}
                </Text>
              </View>
            );
          })
        )}
        <View style={styles.subtotalRow}>
          <Text style={styles.subtotalLbl}>TOTAL EXPENSES</Text>
          <Text style={styles.subtotalVal}>{formatINR(bill.totalExpensesPaise)}</Text>
        </View>

        {/* 4. Bill Total & Account Balance */}
        <SectionTitle title="4. BILL TOTAL & ACCOUNT BALANCE" />
        <SummaryLine label="Product Amount" value={formatINR(bill.productAmountPaise)} />
        <SummaryLine
          label={expenseLabel(bill.expenseTreatment)}
          value={expenseAmount(bill.totalExpensesPaise, bill.expenseTreatment)}
          valColor={bill.expenseTreatment === 'deduct' ? '#B45309' : '#0F172A'}
        />
        {farmerCuttingPaise > 0 ? (
          <>
            <SummaryLine
              label="Subtotal (Before Cutting)"
              value={formatINR(subtotalBeforeCutting)}
            />
            <SummaryLine
              label="Less: Farmer Cutting"
              value={`−${formatINR(farmerCuttingPaise)}`}
              valColor="#B45309"
            />
          </>
        ) : null}
        <SummaryLine
          label="TODAY'S TOTAL AMOUNT"
          value={formatINR(todayAmt)}
          highlight
        />
        <SummaryLine
          label="Previous Balance (O.B)"
          value={formatINR(accountSummary.openingBalancePaise)}
        />
        <SummaryLine
          label="TOTAL BALANCE"
          value={formatINR(totalBalance)}
          subtotal
        />
        <SummaryLine
          label="Amount Received Today"
          value={`−${formatINR(accountSummary.paymentsReceivedPaise)}`}
          valColor="#0E7C52"
        />
        <SummaryLine
          label="REMAINING BALANCE"
          value={formatINR(remainingBalance)}
          highlight
        />
        <SummaryLine
          label="Additional Interest / Adj"
          value={`+${formatINR(accountSummary.interestAndAdjustmentsPaise)}`}
          valColor="#B45309"
        />
        <View style={styles.grandRow}>
          <Text style={styles.grandLbl}>FINAL BALANCE (CARRY FORWARD)</Text>
          <Text style={styles.grandVal}>{formatINR(accountSummary.closingBalancePaise)}</Text>
        </View>

        <Text style={styles.footer}>
          {business.businessName} · GSTIN: {business.gstin || '37AQFPM9201L1ZK'} ·{' '}
          {new Date().toLocaleString('en-IN')}
        </Text>
      </View>
    </View>
  );
});

const SectionTitle: React.FC<{ title: string }> = ({ title }) => (
  <View style={styles.secTitleRow}>
    <View style={styles.secAccent} />
    <Text style={styles.secTitle}>{title}</Text>
  </View>
);

const SummaryLine: React.FC<{
  label: string;
  value: string;
  valColor?: string;
  subtotal?: boolean;
  highlight?: boolean;
}> = ({ label, value, valColor, subtotal, highlight }) => (
  <View
    style={[
      styles.sumRow,
      subtotal && styles.sumSubtotal,
      highlight && styles.sumHighlight,
    ]}
  >
    <Text style={[styles.sumLbl, (subtotal || highlight) && styles.sumLblBold]}>{label}</Text>
    <Text
      style={[
        styles.sumVal,
        (subtotal || highlight) && styles.sumValBold,
        valColor ? { color: valColor } : null,
      ]}
    >
      {value}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  sheet: {
    width: 420,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
  },
  header: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 13,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  metaText: {
    color: '#E5C97B',
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#C59B3B',
    overflow: 'hidden',
    backgroundColor: '#121212',
    marginRight: 11,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  brandText: {
    flex: 1,
  },
  brandName: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  brandSub: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 8.5,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  goldBar: {
    height: 3,
    backgroundColor: '#C59B3B',
  },
  body: {
    padding: 14,
  },
  metaGrid: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#D5DEE8',
    marginBottom: 12,
  },
  metaRow: {
    flexDirection: 'row',
  },
  metaRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#D5DEE8',
  },
  metaCell: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  metaCellBorder: {
    borderRightWidth: 1,
    borderRightColor: '#D5DEE8',
  },
  metaLbl: {
    fontSize: 7.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  metaVal: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 1,
  },
  secTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 9,
    marginBottom: 4,
  },
  secAccent: {
    width: 3,
    height: 11,
    backgroundColor: '#0A2540',
    marginRight: 6,
  },
  secTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: 0.6,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F2E4D',
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  th: {
    color: '#F5E2AC',
    fontSize: 7.6,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 5.5,
    borderBottomWidth: 0.8,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  rowAlt: {
    backgroundColor: '#F8FAFC',
  },
  td: {
    fontSize: 9,
    color: '#0F172A',
  },
  bold: { fontWeight: '700' },
  muted: { color: '#475569' },
  navy: { color: '#0A2540' },
  right: { textAlign: 'right' },
  emptyText: {
    fontSize: 8.8,
    color: '#64748B',
  },
  subtotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderTopWidth: 1,
    borderTopColor: '#0A2540',
    borderBottomWidth: 0.8,
    borderBottomColor: '#CBD5E1',
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 4,
  },
  subtotalLbl: {
    fontSize: 9.2,
    fontWeight: '800',
    color: '#0A2540',
  },
  subtotalVal: {
    fontSize: 9.6,
    fontWeight: '800',
    color: '#0A2540',
  },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5.5,
    borderWidth: 0.6,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  sumSubtotal: {
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#94A3B8',
  },
  sumHighlight: {
    backgroundColor: '#EEF4FA',
    borderTopWidth: 1.2,
    borderBottomWidth: 1.2,
    borderColor: '#0A2540',
  },
  sumLbl: {
    fontSize: 9.4,
    fontWeight: '600',
    color: '#1E293B',
  },
  sumLblBold: {
    fontWeight: '800',
    color: '#0A2540',
  },
  sumVal: {
    fontSize: 9.6,
    fontWeight: '700',
    color: '#0F172A',
  },
  sumValBold: {
    fontWeight: '800',
    color: '#0A2540',
    fontSize: 10,
  },
  grandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0A2540',
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#C59B3B',
    paddingHorizontal: 9,
    paddingVertical: 9,
  },
  grandLbl: {
    fontSize: 9.6,
    fontWeight: '800',
    color: '#F5E2AC',
    letterSpacing: 0.3,
  },
  grandVal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#F5E2AC',
  },
  footer: {
    marginTop: 10,
    fontSize: 7.5,
    color: '#64748B',
    textAlign: 'center',
  },
});
