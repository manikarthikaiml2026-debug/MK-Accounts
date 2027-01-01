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
 * Clean, company-grade Share Details card (440pt -> captured at 1440px PNG).
 * Combines Particulars & Weight/Rate Calculation into one crystal-clear table,
 * followed by Expenses and Account Summary so every detail is readable at a glance.
 */
export const TransactionShareCard = React.forwardRef<View, Props>(({ data }, ref) => {
  const { bill, items, calculation, expenses, accountSummary, business } = data;
  const visibleExpenses = expenses.filter((e) => e.amountPaise > 0);
  const calcRows = calculation?.rows ?? [];

  const farmerCuttingPaise = Math.max(0, bill.farmerCuttingPaise || 0);
  const todayAmt = accountSummary.billAmountPaise || bill.finalTransactionAmountPaise;
  const totalBalance = accountSummary.openingBalancePaise + todayAmt;
  const remainingBalance = totalBalance - accountSummary.paymentsReceivedPaise;

  // Merge particulars boxes with calc rows by index/name for a single clear table
  const tableRows =
    calcRows.length > 0
      ? calcRows.map((r, i) => ({
          key: r._id || String(i),
          name: r.particulars,
          boxes: items[i]?.boxes ?? 0,
          gross: r.grossWeight,
          net: r.netWeight,
          rate: r.ratePaise,
          amount: r.amountPaise,
        }))
      : items.map((it, i) => ({
          key: it._id || String(i),
          name: it.particulars,
          boxes: it.boxes,
          gross: it.totalWeight,
          net: it.totalWeight,
          rate: 0,
          amount: 0,
        }));

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      {/* Clean Company Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.logoBox}>
            <Image source={APP_LOGO} style={styles.logoImg} resizeMode="cover" fadeDuration={0} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandName} numberOfLines={1}>
              {business.businessName.toUpperCase()}
            </Text>
            <Text style={styles.brandMeta}>
              GSTIN: {business.gstin || '37AQFPM9201L1ZK'}
              {business.contactPhone ? `  •  Mob: ${business.contactPhone}` : ''}
            </Text>
          </View>
          <View style={styles.billTag}>
            <Text style={styles.billTagTxt}>BILL #{bill.billNumber}</Text>
          </View>
        </View>
      </View>

      {/* Customer & Vehicle Strip */}
      <View style={styles.infoGrid}>
        <View style={styles.infoCell}>
          <Text style={styles.infoLabel}>CUSTOMER</Text>
          <Text style={styles.infoVal} numberOfLines={1}>
            {bill.customerNameSnapshot}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.infoLabel}>DATE</Text>
          <Text style={styles.infoVal}>{formatDisplayDate(bill.billDate)}</Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.infoLabel}>VEHICLE</Text>
          <Text style={styles.infoVal} numberOfLines={1}>
            {bill.vehicleNumber || '-'}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        {/* Single Clear Items & Calculation Table */}
        <Text style={styles.sectionTitle}>ITEMS & WEIGHT CALCULATION</Text>
        <View style={styles.table}>
          <View style={styles.thRow}>
            <Text style={[styles.th, { flex: 1.9 }]}>Particulars</Text>
            <Text style={[styles.th, styles.right, { flex: 0.7 }]}>Box</Text>
            <Text style={[styles.th, styles.right, { flex: 1.05 }]}>Net kg</Text>
            <Text style={[styles.th, styles.right, { flex: 0.95 }]}>Rate</Text>
            <Text style={[styles.th, styles.right, { flex: 1.35 }]}>Amount</Text>
          </View>

          {tableRows.length === 0 ? (
            <View style={styles.tr}>
              <Text style={styles.muted}>No items</Text>
            </View>
          ) : (
            tableRows.map((row, idx) => (
              <View key={row.key} style={[styles.tr, idx % 2 === 1 && styles.trAlt]}>
                <View style={{ flex: 1.9, paddingRight: 4 }}>
                  <Text style={styles.tdBold} numberOfLines={1}>
                    {idx + 1}. {row.name}
                  </Text>
                  <Text style={styles.tdSub}>Gross: {row.gross.toFixed(1)} kg</Text>
                </View>
                <Text style={[styles.td, styles.right, { flex: 0.7 }]}>
                  {row.boxes > 0 ? row.boxes : '-'}
                </Text>
                <Text style={[styles.td, styles.right, { flex: 1.05 }]}>
                  {row.net.toFixed(1)}
                </Text>
                <Text style={[styles.td, styles.right, { flex: 0.95 }]}>
                  {row.rate > 0 ? formatINR(row.rate) : '-'}
                </Text>
                <Text style={[styles.tdBold, styles.right, { flex: 1.35 }]}>
                  {row.amount > 0 ? formatINR(row.amount) : '-'}
                </Text>
              </View>
            ))
          )}

          <View style={styles.tfoot}>
            <Text style={[styles.tfootTxt, { flex: 1.9 }]}>
              Total ({bill.totalBoxes} Boxes)
            </Text>
            <Text style={[styles.tfootTxt, styles.right, { flex: 1.75 }]}>
              {calculation ? `${calculation.totalNetWeight.toFixed(1)} kg` : `${bill.totalGrossWeight.toFixed(1)} kg`}
            </Text>
            <Text style={[styles.tfootTxt, styles.right, { flex: 2.3 }]}>
              {formatINR(bill.productAmountPaise)}
            </Text>
          </View>
        </View>

        {/* Expenses */}
        {visibleExpenses.length > 0 ? (
          <>
            <Text style={[styles.sectionTitle, { marginTop: 12 }]}>EXPENSES</Text>
            <View style={styles.box}>
              {visibleExpenses.map((e, i) => {
                const detail =
                  e.quantity && e.ratePaise ? ` (${e.quantity} × ${formatINR(e.ratePaise)})` : '';
                return (
                  <View key={e._id || i} style={[styles.kvRow, i > 0 && styles.kvBorder]}>
                    <Text style={styles.kvKey}>
                      {e.name}
                      {detail}
                    </Text>
                    <Text style={styles.kvVal}>{formatINR(e.amountPaise)}</Text>
                  </View>
                );
              })}
              <View style={[styles.kvRow, styles.kvTotal]}>
                <Text style={styles.kvTotalKey}>Total Expenses</Text>
                <Text style={styles.kvTotalVal}>{formatINR(bill.totalExpensesPaise)}</Text>
              </View>
            </View>
          </>
        ) : null}

        {/* Clear Account Summary */}
        <Text style={[styles.sectionTitle, { marginTop: 12 }]}>ACCOUNT SUMMARY</Text>
        <View style={styles.box}>
          <View style={styles.kvRow}>
            <Text style={styles.kvKey}>Product Amount</Text>
            <Text style={styles.kvVal}>{formatINR(bill.productAmountPaise)}</Text>
          </View>
          <View style={[styles.kvRow, styles.kvBorder]}>
            <Text style={styles.kvKey}>{expenseLabel(bill.expenseTreatment)}</Text>
            <Text style={styles.kvVal}>
              {expenseSigned(bill.totalExpensesPaise, bill.expenseTreatment)}
            </Text>
          </View>
          {farmerCuttingPaise > 0 ? (
            <View style={[styles.kvRow, styles.kvBorder]}>
              <Text style={[styles.kvKey, { color: '#B45309' }]}>Less: Farmer Cutting</Text>
              <Text style={[styles.kvVal, { color: '#B45309' }]}>
                −{formatINR(farmerCuttingPaise)}
              </Text>
            </View>
          ) : null}

          <View style={[styles.kvRow, styles.kvHighlight]}>
            <Text style={styles.kvTotalKey}>Today&apos;s Bill Total</Text>
            <Text style={styles.kvTotalVal}>{formatINR(todayAmt)}</Text>
          </View>

          <View style={[styles.kvRow, styles.kvBorder]}>
            <Text style={styles.kvKey}>Previous Balance (O.B)</Text>
            <Text style={styles.kvVal}>{formatINR(accountSummary.openingBalancePaise)}</Text>
          </View>
          <View style={[styles.kvRow, styles.kvBorder]}>
            <Text style={styles.kvTotalKey}>Total Balance</Text>
            <Text style={styles.kvTotalVal}>{formatINR(totalBalance)}</Text>
          </View>
          <View style={[styles.kvRow, styles.kvBorder]}>
            <Text style={[styles.kvKey, { color: '#0D7C52' }]}>Amount Received</Text>
            <Text style={[styles.kvVal, { color: '#0D7C52' }]}>
              −{formatINR(accountSummary.paymentsReceivedPaise)}
            </Text>
          </View>
          {accountSummary.interestAndAdjustmentsPaise !== 0 ? (
            <>
              <View style={[styles.kvRow, styles.kvBorder]}>
                <Text style={styles.kvKey}>Remaining Balance</Text>
                <Text style={styles.kvVal}>{formatINR(remainingBalance)}</Text>
              </View>
              <View style={[styles.kvRow, styles.kvBorder]}>
                <Text style={[styles.kvKey, { color: '#B45309' }]}>Interest / Adjustments</Text>
                <Text style={[styles.kvVal, { color: '#B45309' }]}>
                  +{formatINR(accountSummary.interestAndAdjustmentsPaise)}
                </Text>
              </View>
            </>
          ) : null}

          <View style={styles.closingBar}>
            <Text style={styles.closingTxt}>CLOSING BALANCE</Text>
            <Text style={styles.closingVal}>{formatINR(accountSummary.closingBalancePaise)}</Text>
          </View>
        </View>

        <Text style={styles.footer}>
          {business.businessName} · Generated on {formatDisplayDate(new Date().toISOString())}
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: 440,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  header: {
    backgroundColor: '#0B2A4A',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBox: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandName: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  brandMeta: {
    color: '#CBD5E1',
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 2,
  },
  billTag: {
    backgroundColor: '#F7D469',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  billTagTxt: {
    color: '#081F3A',
    fontSize: 11,
    fontWeight: '800',
  },
  infoGrid: {
    flexDirection: 'row',
    backgroundColor: '#F4F7FA',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE4EE',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
  },
  infoCell: {
    flex: 1,
  },
  infoLabel: {
    color: '#64748B',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  infoVal: {
    color: '#0F1F2E',
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  body: {
    padding: 14,
  },
  sectionTitle: {
    color: '#0B2A4A',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 5,
  },
  table: {
    borderWidth: 1,
    borderColor: '#DCE4EE',
    borderRadius: 8,
    overflow: 'hidden',
  },
  thRow: {
    flexDirection: 'row',
    backgroundColor: '#EBF1F6',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#DCE4EE',
  },
  th: {
    color: '#0B2A4A',
    fontSize: 9.5,
    fontWeight: '800',
  },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 0.7,
    borderBottomColor: '#E2E8F0',
  },
  trAlt: {
    backgroundColor: '#FAFCFF',
  },
  td: {
    color: '#1E293B',
    fontSize: 10.5,
    fontWeight: '600',
  },
  tdBold: {
    color: '#0F1F2E',
    fontSize: 10.8,
    fontWeight: '800',
  },
  tdSub: {
    color: '#64748B',
    fontSize: 8.8,
    marginTop: 1,
  },
  right: {
    textAlign: 'right',
  },
  tfoot: {
    flexDirection: 'row',
    backgroundColor: '#F4F7FA',
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  tfootTxt: {
    color: '#0B2A4A',
    fontSize: 11,
    fontWeight: '800',
  },
  box: {
    borderWidth: 1,
    borderColor: '#DCE4EE',
    borderRadius: 8,
    overflow: 'hidden',
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6.5,
  },
  kvBorder: {
    borderTopWidth: 0.7,
    borderTopColor: '#E2E8F0',
  },
  kvHighlight: {
    backgroundColor: '#EBF1F6',
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
  },
  kvTotal: {
    backgroundColor: '#F4F7FA',
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
  },
  kvKey: {
    color: '#334155',
    fontSize: 10.8,
    fontWeight: '600',
  },
  kvVal: {
    color: '#0F1F2E',
    fontSize: 11.2,
    fontWeight: '700',
  },
  kvTotalKey: {
    color: '#0B2A4A',
    fontSize: 11.2,
    fontWeight: '800',
  },
  kvTotalVal: {
    color: '#0B2A4A',
    fontSize: 11.8,
    fontWeight: '800',
  },
  closingBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0B2A4A',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  closingTxt: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  closingVal: {
    color: '#F7D469',
    fontSize: 14,
    fontWeight: '800',
  },
  muted: {
    color: '#64748B',
    fontSize: 10,
  },
  footer: {
    marginTop: 10,
    textAlign: 'center',
    fontSize: 8.8,
    color: '#64748B',
  },
});
