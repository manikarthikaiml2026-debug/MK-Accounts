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
 * Compact, crisp visual statement card (380pt wide -> captured at 1080px PNG).
 * Matches the clean, screen-fitting first design so the entire bill is readable
 * at a glance on WhatsApp without zooming or excessive height.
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
          <Text style={styles.brandName} numberOfLines={1}>
            {business.businessName.toUpperCase()}
          </Text>
        </View>
      </View>
      <View style={styles.goldLine} />

      <View style={styles.body}>
        {/* BILL DETAILS */}
        <SectionHeader title="BILL DETAILS" />
        <View style={styles.detailRow}>
          <Text style={styles.detailBold}>Bill #{bill.billNumber}</Text>
          <Text style={styles.detailBold}>{formatDisplayDate(bill.billDate)}</Text>
        </View>
        <View style={[styles.detailRow, { marginBottom: 4 }]}>
          <Text style={styles.detailSub} numberOfLines={1}>
            To: {bill.customerNameSnapshot}
          </Text>
          <Text style={styles.detailSub} numberOfLines={1}>
            Vehicle: {bill.vehicleNumber}
          </Text>
        </View>

        {/* PARTICULARS */}
        <SectionHeader title="PARTICULARS" />
        {items.length === 0 ? (
          <View style={styles.line}>
            <Text style={styles.muted}>No particulars</Text>
          </View>
        ) : (
          items.map((it, i) => (
            <View key={it._id || i} style={styles.line}>
              <Text style={styles.lineLeft} numberOfLines={1}>
                {it.serialNumber}. {it.particulars} ({it.boxes} boxes)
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
            <View key={r._id || i} style={styles.line}>
              <Text style={styles.lineLeft} numberOfLines={1}>
                {r.particulars} ({r.grossWeight.toFixed(1)} − {r.deductionPercent}% ={' '}
                {r.netWeight.toFixed(1)} kg × {formatINR(r.ratePaise)})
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
              <View key={e._id || i} style={styles.line}>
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
              <Text style={[styles.lineLeft, { color: '#B45309' }]}>Less: Farmer Cutting</Text>
              <Text style={[styles.lineRight, { color: '#B45309' }]}>
                −{formatINR(farmerCuttingPaise)}
              </Text>
            </View>
          </>
        ) : null}
        <View style={styles.line}>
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
        <View style={styles.line}>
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
    width: 380,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6DEE8',
  },
  header: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 14,
    paddingTop: 9,
    paddingBottom: 11,
  },
  topMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  metaTxt: {
    color: '#E5C97B',
    fontSize: 8.5,
    fontWeight: '700',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: '#C59B3B',
    overflow: 'hidden',
    backgroundColor: '#171717',
    marginRight: 8,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandName: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  goldLine: {
    height: 2.5,
    backgroundColor: '#C59B3B',
  },
  body: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
  },
  secHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F6FA',
    paddingVertical: 3.5,
    paddingRight: 8,
    marginTop: 7,
    marginBottom: 3,
  },
  secBar: {
    width: 3,
    height: 11,
    backgroundColor: '#0A2540',
    marginRight: 6,
  },
  secTxt: {
    color: '#0A2540',
    fontSize: 8.8,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  detailBold: {
    color: '#0F172A',
    fontSize: 10,
    fontWeight: '800',
  },
  detailSub: {
    color: '#334155',
    fontSize: 9.5,
    fontWeight: '600',
    maxWidth: '52%',
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 3.5,
    borderBottomWidth: 0.6,
    borderBottomColor: '#E5EBF2',
  },
  lineLeft: {
    flex: 1,
    color: '#1E293B',
    fontSize: 9.2,
    fontWeight: '500',
    paddingRight: 8,
  },
  lineRight: {
    color: '#0F172A',
    fontSize: 9.5,
    fontWeight: '700',
  },
  lineBold: {
    flex: 1,
    color: '#0F172A',
    fontSize: 9.6,
    fontWeight: '800',
  },
  lineBoldRight: {
    color: '#0F172A',
    fontSize: 10,
    fontWeight: '800',
  },
  muted: {
    color: '#64748B',
    fontSize: 9,
  },
  subtotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderTopWidth: 0.8,
    borderTopColor: '#94A3B8',
    marginTop: 1,
  },
  totalBand: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 6,
    paddingVertical: 4.5,
    borderTopWidth: 0.8,
    borderBottomWidth: 0.8,
    borderColor: '#94A3B8',
  },
  subtotalTxt: {
    color: '#0A2540',
    fontSize: 9.5,
    fontWeight: '800',
  },
  grandBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0A2540',
    paddingHorizontal: 8,
    paddingVertical: 7,
    marginTop: 2,
  },
  grandTxt: {
    color: '#FFFFFF',
    fontSize: 9.8,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  grandVal: {
    color: '#F5E2AC',
    fontSize: 12,
    fontWeight: '800',
  },
  footer: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 7.5,
    color: '#64748B',
  },
});
