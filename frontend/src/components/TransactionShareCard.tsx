import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { ExpenseTreatment, FullTransactionPayload } from '../types/api';
import { formatDisplayDate, formatINR } from '../utils/format';
import { APP_LOGO } from './AnimatedLoader';

interface Props {
  data: FullTransactionPayload;
}

function expenseLabel(t: ExpenseTreatment): string {
  if (t === 'deduct') return 'Less: Expenses';
  if (t === 'add') return 'Add: Expenses';
  return 'Expenses (Separate)';
}

function expenseSigned(paise: number, t: ExpenseTreatment): string {
  if (t === 'deduct') return `−${formatINR(paise)}`;
  if (t === 'add') return `+${formatINR(paise)}`;
  return formatINR(paise);
}

/**
 * High-clarity, compact visual statement card (420pt -> captured at 1440px wide PNG).
 * Maintains the exact compact calculation structure with larger, sharper typography
 * and clean contrast so every number stays crystal clear on WhatsApp.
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
    <View ref={ref} collapsable={false} style={styles.card}>
      {/* Compact Royal Navy Header */}
      <View style={styles.header}>
        <View style={styles.topMeta}>
          <Text style={styles.metaTxt}>GSTIN: {business.gstin || '37AQFPM9201L1ZK'}</Text>
          <Text style={styles.metaTxt}>
            {business.contactPhone ? `Mob: ${business.contactPhone}` : `Bill #${bill.billNumber}`}
          </Text>
        </View>
        <View style={styles.brandRow}>
          <View style={styles.logoCircle}>
            <Image source={APP_LOGO} style={styles.logoImg} resizeMode="cover" fadeDuration={0} />
          </View>
          <View>
            <Text style={styles.brandName} numberOfLines={1}>
              {business.businessName.toUpperCase()}
            </Text>
            <Text style={styles.brandSub}>BILL OF SUPPLY • ACCOUNT STATEMENT</Text>
          </View>
        </View>
      </View>
      <View style={styles.goldLine} />

      <View style={styles.body}>
        {/* BILL DETAILS */}
        <SectionHeader title="BILL DETAILS" />
        <View style={styles.detailBox}>
          <View style={styles.detailRow}>
            <Text style={styles.detailBold}>Bill #{bill.billNumber}</Text>
            <Text style={styles.detailBold}>{formatDisplayDate(bill.billDate)}</Text>
          </View>
          <View style={[styles.detailRow, { marginTop: 2 }]}>
            <Text style={styles.detailSub} numberOfLines={1}>
              To: {bill.customerNameSnapshot}
            </Text>
            <Text style={styles.detailSub} numberOfLines={1}>
              Vehicle: {bill.vehicleNumber}
            </Text>
          </View>
        </View>

        {/* PARTICULARS */}
        <SectionHeader title="PARTICULARS" />
        {items.length === 0 ? (
          <View style={styles.line}>
            <Text style={styles.muted}>No particulars</Text>
          </View>
        ) : (
          items.map((it, i) => (
            <View key={it._id || i} style={[styles.line, i % 2 === 1 && styles.lineAlt]}>
              <Text style={styles.lineLeft} numberOfLines={1}>
                {it.serialNumber}. {it.particulars}
                {it.boxes > 0 ? ` (${it.boxes} bx)` : ''}
              </Text>
              <Text style={styles.lineRight}>{it.totalWeight.toFixed(1)} kg</Text>
            </View>
          ))
        )}
        <View style={styles.subtotal}>
          <Text style={styles.subtotalTxt}>Total Boxes: {bill.totalBoxes}</Text>
          <Text style={styles.subtotalTxt}>{bill.totalGrossWeight.toFixed(1)} kg</Text>
        </View>

        {/* WEIGHT & AMOUNT CALCULATION */}
        <SectionHeader title="WEIGHT & AMOUNT CALCULATION" />
        {calcRows.length === 0 ? (
          <View style={styles.line}>
            <Text style={styles.muted}>Calculation pending</Text>
          </View>
        ) : (
          calcRows.map((r, i) => (
            <View key={r._id || i} style={[styles.line, i % 2 === 1 && styles.lineAlt]}>
              <Text style={styles.lineLeft} numberOfLines={2}>
                <Text style={styles.itemTitle}>{r.particulars}</Text>
                {' '}({r.grossWeight.toFixed(1)} − {r.deductionPercent}% = {r.netWeight.toFixed(1)} kg ×{' '}
                {formatINR(r.ratePaise)})
              </Text>
              <Text style={styles.lineRight}>{formatINR(r.amountPaise)}</Text>
            </View>
          ))
        )}
        <View style={styles.subtotal}>
          <Text style={styles.subtotalTxt}>Product Amount</Text>
          <Text style={styles.subtotalTxt}>{formatINR(bill.productAmountPaise)}</Text>
        </View>

        {/* EXPENSES */}
        <SectionHeader title="EXPENSES" />
        {visibleExpenses.length === 0 ? (
          <View style={styles.line}>
            <Text style={styles.muted}>No expenses</Text>
          </View>
        ) : (
          visibleExpenses.map((e, i) => {
            const detail =
              e.quantity && e.ratePaise ? ` (${e.quantity} × ${formatINR(e.ratePaise)})` : '';
            return (
              <View key={e._id || i} style={[styles.line, i % 2 === 1 && styles.lineAlt]}>
                <Text style={styles.lineLeft} numberOfLines={1}>
                  {e.name}
                  {detail}
                </Text>
                <Text style={styles.lineRight}>{formatINR(e.amountPaise)}</Text>
              </View>
            );
          })
        )}
        <View style={styles.subtotal}>
          <Text style={styles.subtotalTxt}>Total Expenses</Text>
          <Text style={styles.subtotalTxt}>{formatINR(bill.totalExpensesPaise)}</Text>
        </View>

        {/* ACCOUNT & BALANCE SUMMARY */}
        <SectionHeader title="ACCOUNT & BALANCE SUMMARY" />
        <View style={styles.line}>
          <Text style={styles.lineLeft}>Product Amount</Text>
          <Text style={styles.lineRight}>{formatINR(bill.productAmountPaise)}</Text>
        </View>
        <View style={styles.line}>
          <Text style={styles.lineLeft}>{expenseLabel(bill.expenseTreatment)}</Text>
          <Text
            style={[
              styles.lineRight,
              bill.expenseTreatment === 'deduct' && { color: '#B45309' },
            ]}
          >
            {expenseSigned(bill.totalExpensesPaise, bill.expenseTreatment)}
          </Text>
        </View>
        {farmerCuttingPaise > 0 ? (
          <>
            <View style={styles.line}>
              <Text style={styles.lineLeft}>Subtotal (Before Cutting)</Text>
              <Text style={styles.lineRight}>{formatINR(subtotalBeforeCutting)}</Text>
            </View>
            <View style={styles.line}>
              <Text style={[styles.lineLeft, { color: '#B45309', fontWeight: '700' }]}>
                Less: Farmer Cutting
              </Text>
              <Text style={[styles.lineRight, { color: '#B45309' }]}>
                −{formatINR(farmerCuttingPaise)}
              </Text>
            </View>
          </>
        ) : null}
        <View style={[styles.line, styles.highlightBand]}>
          <Text style={styles.lineBold}>Today's Total Amount</Text>
          <Text style={styles.lineBoldRight}>{formatINR(todayAmt)}</Text>
        </View>
        <View style={styles.line}>
          <Text style={styles.lineLeft}>Previous Balance (O.B)</Text>
          <Text style={styles.lineRight}>{formatINR(accountSummary.openingBalancePaise)}</Text>
        </View>
        <View style={styles.totalBand}>
          <Text style={styles.subtotalTxt}>Total Balance</Text>
          <Text style={styles.subtotalTxt}>{formatINR(totalBalance)}</Text>
        </View>
        <View style={styles.line}>
          <Text style={[styles.lineLeft, { color: '#0E7C52', fontWeight: '700' }]}>
            Amount Received Today
          </Text>
          <Text style={[styles.lineRight, { color: '#0E7C52' }]}>
            −{formatINR(accountSummary.paymentsReceivedPaise)}
          </Text>
        </View>
        <View style={[styles.line, styles.highlightBand]}>
          <Text style={[styles.lineBold, { color: '#0A2540' }]}>Remaining Balance</Text>
          <Text style={[styles.lineBoldRight, { color: '#0A2540' }]}>
            {formatINR(remainingBalance)}
          </Text>
        </View>
        <View style={styles.line}>
          <Text style={[styles.lineLeft, { color: '#B45309', fontWeight: '700' }]}>
            Additional Interest / Adj
          </Text>
          <Text style={[styles.lineRight, { color: '#B45309' }]}>
            +{formatINR(accountSummary.interestAndAdjustmentsPaise)}
          </Text>
        </View>
        <View style={styles.grandBar}>
          <Text style={styles.grandTxt}>FINAL BALANCE (CARRY FORWARD)</Text>
          <Text style={styles.grandVal}>{formatINR(accountSummary.closingBalancePaise)}</Text>
        </View>

        <Text style={styles.footer}>
          {business.businessName} · {new Date().toLocaleString('en-IN')}
        </Text>
      </View>
    </View>
  );
});

const SectionHeader: React.FC<{ title: string }> = ({ title }) => (
  <View style={styles.secHdr}>
    <View style={styles.secBar} />
    <Text style={styles.secTxt}>{title}</Text>
  </View>
);

const styles = StyleSheet.create({
  card: {
    width: 420,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  header: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  topMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  metaTxt: {
    color: '#E5C97B',
    fontSize: 9.5,
    fontWeight: '700',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.4,
    borderColor: '#C59B3B',
    overflow: 'hidden',
    backgroundColor: '#171717',
    marginRight: 10,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandName: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  brandSub: {
    color: '#E5C97B',
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginTop: 1,
  },
  goldLine: {
    height: 2.5,
    backgroundColor: '#C59B3B',
  },
  body: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 12,
  },
  secHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingVertical: 4.5,
    paddingRight: 8,
    marginTop: 8,
    marginBottom: 3,
  },
  secBar: {
    width: 3.5,
    height: 12,
    backgroundColor: '#0A2540',
    marginRight: 7,
  },
  secTxt: {
    color: '#0A2540',
    fontSize: 9.8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  detailBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 0.8,
    borderColor: '#CBD5E1',
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 2,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailBold: {
    color: '#0A192F',
    fontSize: 11.5,
    fontWeight: '800',
  },
  detailSub: {
    color: '#1E293B',
    fontSize: 10.5,
    fontWeight: '700',
    maxWidth: '52%',
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4.5,
    borderBottomWidth: 0.7,
    borderBottomColor: '#E2E8F0',
  },
  lineAlt: {
    backgroundColor: '#F8FAFC',
  },
  highlightBand: {
    backgroundColor: '#F1F5F9',
  },
  itemTitle: {
    fontWeight: '800',
    color: '#0A192F',
  },
  lineLeft: {
    flex: 1,
    color: '#1E293B',
    fontSize: 10.5,
    fontWeight: '600',
    paddingRight: 10,
  },
  lineRight: {
    color: '#0A192F',
    fontSize: 11,
    fontWeight: '800',
  },
  lineBold: {
    flex: 1,
    color: '#0A192F',
    fontSize: 11,
    fontWeight: '800',
  },
  lineBoldRight: {
    color: '#0A192F',
    fontSize: 11.5,
    fontWeight: '800',
  },
  muted: {
    color: '#64748B',
    fontSize: 10,
  },
  subtotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: '#94A3B8',
    marginTop: 1,
  },
  totalBand: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 8,
    paddingVertical: 5.5,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#94A3B8',
  },
  subtotalTxt: {
    color: '#0A2540',
    fontSize: 11,
    fontWeight: '800',
  },
  grandBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0A2540',
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#C59B3B',
    paddingHorizontal: 9,
    paddingVertical: 8.5,
    marginTop: 3,
  },
  grandTxt: {
    color: '#FFFFFF',
    fontSize: 10.8,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  grandVal: {
    color: '#F5E2AC',
    fontSize: 13.5,
    fontWeight: '800',
  },
  footer: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 8.5,
    color: '#64748B',
  },
});
