import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { BillItemRecord } from '../types/api';
import { formatDisplayDate } from '../utils/format';
import { APP_LOGO } from './AnimatedLoader';

export interface TupleShareData {
  businessName: string;
  gstin?: string;
  contactPhone?: string;
  billNumber: string;
  billDate: string; // ISO or DD/MM/YYYY
  customerName: string;
  vehicleNumber: string;
  driverName?: string;
  driverMobile?: string;
  remarks?: string;
  items: BillItemRecord[];
  totalBoxes: number;
  totalGrossWeight: number;
}

/**
 * Clean Page-1 Tuple Card (Particulars & Weights ONLY — no rates, expenses, or balances).
 * Captured at 3x PNG for instant WhatsApp sharing.
 */
export const TupleShareCard = React.forwardRef<View, { data: TupleShareData }>(({ data }, ref) => {
  const displayDate = data.billDate.includes('/')
    ? data.billDate
    : formatDisplayDate(data.billDate);

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      {/* Clean Royal Header */}
      <View style={styles.header}>
        <View style={styles.topMeta}>
          <Text style={styles.metaTxt}>GSTIN: {data.gstin || '37AQFPM9201L1ZK'}</Text>
          <Text style={styles.metaTxt}>
            {data.contactPhone ? `Mob: ${data.contactPhone}` : `Bill #${data.billNumber}`}
          </Text>
        </View>
        <View style={styles.brandRow}>
          <View style={styles.logoCircle}>
            <Image source={APP_LOGO} style={styles.logoImg} resizeMode="cover" fadeDuration={0} />
          </View>
          <View>
            <Text style={styles.brandName}>{data.businessName.toUpperCase()}</Text>
            <Text style={styles.brandSub}>BILL OF SUPPLY — PARTICULARS</Text>
          </View>
        </View>
      </View>
      <View style={styles.goldLine} />

      <View style={styles.body}>
        {/* Bill Details */}
        <View style={styles.detailGrid}>
          <View style={[styles.detailRow, styles.detailBorder]}>
            <View style={[styles.detailCell, styles.cellRightBorder]}>
              <Text style={styles.lbl}>BILL NO.</Text>
              <Text style={styles.val}>#{data.billNumber || '-'}</Text>
            </View>
            <View style={styles.detailCell}>
              <Text style={styles.lbl}>DATE</Text>
              <Text style={styles.val}>{displayDate}</Text>
            </View>
          </View>
          <View style={[styles.detailRow, styles.detailBorder]}>
            <View style={[styles.detailCell, styles.cellRightBorder]}>
              <Text style={styles.lbl}>TO (CUSTOMER)</Text>
              <Text style={styles.val} numberOfLines={1}>
                {data.customerName}
              </Text>
            </View>
            <View style={styles.detailCell}>
              <Text style={styles.lbl}>VEHICLE NO.</Text>
              <Text style={styles.val} numberOfLines={1}>
                {data.vehicleNumber}
              </Text>
            </View>
          </View>
          {(data.driverName || data.driverMobile) ? (
            <View style={styles.detailRow}>
              <View style={[styles.detailCell, styles.cellRightBorder]}>
                <Text style={styles.lbl}>DRIVER NAME</Text>
                <Text style={styles.val} numberOfLines={1}>
                  {data.driverName || '—'}
                </Text>
              </View>
              <View style={styles.detailCell}>
                <Text style={styles.lbl}>DRIVER MOBILE</Text>
                <Text style={styles.val} numberOfLines={1}>
                  {data.driverMobile || '—'}
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Particulars Table */}
        <View style={styles.tableWrap}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, { width: 28, textAlign: 'center' }]}>SL</Text>
            <Text style={[styles.th, { flex: 1.5 }]}>PARTICULARS</Text>
            <Text style={[styles.th, { width: 52, textAlign: 'center' }]}>COUNT</Text>
            <Text style={[styles.th, { width: 48, textAlign: 'right' }]}>BOX</Text>
            <Text style={[styles.th, { width: 56, textAlign: 'right' }]}>BOX WT</Text>
            <Text style={[styles.th, { width: 74, textAlign: 'right' }]}>TOTAL WT</Text>
          </View>

          {data.items.length === 0 ? (
            <View style={styles.row}>
              <Text style={styles.muted}>No particulars entered</Text>
            </View>
          ) : (
            data.items.map((it, idx) => (
              <View key={idx} style={[styles.row, idx % 2 === 1 && styles.rowAlt]}>
                <Text style={[styles.td, styles.muted, { width: 28, textAlign: 'center' }]}>
                  {idx + 1}
                </Text>
                <Text style={[styles.td, styles.bold, { flex: 1.5 }]} numberOfLines={1}>
                  {it.particulars}
                </Text>
                <Text style={[styles.td, { width: 52, textAlign: 'center' }]}>
                  {it.count || '—'}
                </Text>
                <Text style={[styles.td, { width: 48, textAlign: 'right' }]}>
                  {it.boxes > 0 ? it.boxes : '—'}
                </Text>
                <Text style={[styles.td, { width: 56, textAlign: 'right' }]}>
                  {it.boxWeight !== undefined && it.boxWeight !== null
                    ? it.boxWeight.toFixed(1)
                    : '—'}
                </Text>
                <Text style={[styles.td, styles.bold, { width: 74, textAlign: 'right' }]}>
                  {it.totalWeight.toFixed(1)} kg
                </Text>
              </View>
            ))
          )}

          {/* TOTAL Footer Row */}
          <View style={styles.totalRow}>
            <Text style={[styles.totalTxt, { width: 28 }]} />
            <Text style={[styles.totalTxt, { flex: 1.5 }]}>TOTAL</Text>
            <Text style={[styles.totalTxt, { width: 52 }]} />
            <Text style={[styles.totalTxt, { width: 48, textAlign: 'right' }]}>
              {data.totalBoxes}
            </Text>
            <Text style={[styles.totalTxt, { width: 56 }]} />
            <Text style={[styles.totalTxt, { width: 74, textAlign: 'right' }]}>
              {data.totalGrossWeight.toFixed(1)} kg
            </Text>
          </View>
        </View>

        {data.remarks ? (
          <Text style={styles.remarks}>Remarks: {data.remarks}</Text>
        ) : null}

        <Text style={styles.footer}>
          {data.businessName} · Particulars Sheet
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: 420,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  header: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 14,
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
    borderWidth: 1.5,
    borderColor: '#C59B3B',
    overflow: 'hidden',
    backgroundColor: '#171717',
    marginRight: 10,
  },
  logoImg: { width: '100%', height: '100%' },
  brandName: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  brandSub: {
    color: '#E5C97B',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginTop: 1,
  },
  goldLine: { height: 2.5, backgroundColor: '#C59B3B' },
  body: { padding: 12 },
  detailGrid: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    marginBottom: 10,
  },
  detailRow: { flexDirection: 'row' },
  detailBorder: { borderBottomWidth: 1, borderBottomColor: '#CBD5E1' },
  detailCell: { flex: 1, paddingHorizontal: 8, paddingVertical: 6 },
  cellRightBorder: { borderRightWidth: 1, borderRightColor: '#CBD5E1' },
  lbl: { fontSize: 8, fontWeight: '700', color: '#64748B', letterSpacing: 0.4 },
  val: { fontSize: 11, fontWeight: '800', color: '#0F172A', marginTop: 1 },
  tableWrap: {
    borderWidth: 1,
    borderColor: '#94A3B8',
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A2540',
    paddingHorizontal: 6,
    paddingVertical: 7,
  },
  th: {
    color: '#F5E2AC',
    fontSize: 8.8,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 7,
    borderTopWidth: 0.8,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  rowAlt: { backgroundColor: '#F8FAFC' },
  td: { fontSize: 10.5, color: '#0F172A' },
  bold: { fontWeight: '700' },
  muted: { color: '#64748B', fontSize: 10 },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF4FA',
    borderTopWidth: 1.5,
    borderTopColor: '#0A2540',
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  totalTxt: { fontSize: 11, fontWeight: '800', color: '#0A2540' },
  remarks: { marginTop: 8, fontSize: 9.5, color: '#334155', fontStyle: 'italic' },
  footer: { marginTop: 10, textAlign: 'center', fontSize: 8.5, color: '#64748B' },
});
