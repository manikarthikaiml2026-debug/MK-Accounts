import React, { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  ActivityIndicator,
  Button,
  Chip,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { billsApi } from '../../api/billsApi';
import { getApiErrorMessage } from '../../api/client';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import { BillStepper } from '../../components/BillStepper';
import { ErrorBanner } from '../../components/ErrorBanner';
import { useSettings } from '../../context/SettingsContext';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { BillRecord, FullTransactionPayload, RoundingMode } from '../../types/api';
import { billSessionCache } from '../../utils/billSessionCache';
import { paiseToRupeesString, previewCalcRow, rupeesToPaise } from '../../utils/calculation';
import {
  formatDisplayDate,
  formatIndianNumberInput,
  formatINR,
  parseNumberInput,
} from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'BillCalculation'>;

interface EditableCalcRow {
  billItemId?: string;
  particulars: string;
  grossWeight: number;
  deductionPercent: string;
  manualNetWeight: string;
  isManualNet: boolean;
  adjustmentNote: string;
  rate: string;
}

export const BillCalculationScreen: React.FC<Props> = ({ route, navigation }) => {
  const { billId } = route.params;
  const { settings } = useSettings();
  const { palette } = useAppTheme();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');

  const [bill, setBill] = useState<BillRecord | null>(null);
  const [applyAllPct, setApplyAllPct] = useState(String(settings?.defaultDeductionPercent ?? 5));
  const [weightPrecision, setWeightPrecision] = useState(String(settings?.weightPrecision ?? 1));
  const [weightRounding, setWeightRounding] = useState<RoundingMode>(
    settings?.weightRoundingMode || 'round'
  );
  const [amountRounding, setAmountRounding] = useState<RoundingMode>(
    settings?.amountRoundingMode || 'floor'
  );
  const [rows, setRows] = useState<EditableCalcRow[]>([]);

  const applyPayload = useCallback(
    (full: FullTransactionPayload) => {
      setBill(full.bill);
      const calc = full.calculation;
      const defaultDed = calc?.defaultDeductionPercent ?? settings?.defaultDeductionPercent ?? 5;
      setApplyAllPct(String(defaultDed));
      setWeightPrecision(String(calc?.weightPrecision ?? settings?.weightPrecision ?? 1));
      setWeightRounding(calc?.weightRoundingMode || settings?.weightRoundingMode || 'round');
      setAmountRounding(calc?.amountRoundingMode || settings?.amountRoundingMode || 'floor');

      const mergedRows: EditableCalcRow[] = full.items.map((item, idx) => {
        const existingRow = calc?.rows.find(
          (r) =>
            (r.billItemId && item._id && r.billItemId === item._id) ||
            r.serialNumber === idx + 1
        );
        return {
          billItemId: item._id,
          particulars: item.particulars,
          grossWeight: item.totalWeight,
          deductionPercent: String(existingRow?.deductionPercent ?? defaultDed),
          manualNetWeight: existingRow?.isNetWeightAdjusted ? String(existingRow.netWeight) : '',
          isManualNet: Boolean(existingRow?.isNetWeightAdjusted),
          adjustmentNote: existingRow?.adjustmentNote || '',
          rate: existingRow ? paiseToRupeesString(existingRow.ratePaise) : '',
        };
      });
      setRows(mergedRows);
    },
    [settings]
  );

  const loadBill = useCallback(async () => {
    const cached = billSessionCache.get(billId);
    if (cached) {
      applyPayload(cached);
      setLoading(false);
      return; // Instant 0ms step transition!
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const full = await billsApi.getById(billId);
      applyPayload(full);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [applyPayload, billId]);

  useEffect(() => {
    void loadBill();
  }, [loadBill]);

  // Android hardware Back button always returns to Step 1 (Bill Details), never exits app
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      navigation.navigate('BillEntry', { billId });
      return true;
    });
    return () => sub.remove();
  }, [billId, navigation]);

  const applyDeductionToAll = (pctStr: string) => {
    setApplyAllPct(pctStr);
    setRows((prev) =>
      prev.map((r) => ({ ...r, deductionPercent: pctStr }))
    );
  };

  const precision = Math.min(3, Math.max(0, Number.parseInt(weightPrecision, 10) || 1));

  const computedList = rows.map((row) => {
    const dedPct = Number(row.deductionPercent) || 0;
    const rateRupees = parseNumberInput(row.rate);
    const manualNet =
      row.isManualNet && row.manualNetWeight.trim() !== ''
        ? Number(row.manualNetWeight)
        : null;
    const preview = previewCalcRow({
      grossWeight: row.grossWeight,
      deductionPercent: dedPct,
      rateRupees,
      manualNetWeight: manualNet,
      weightPrecision: precision,
      weightRoundingMode: weightRounding,
      amountRoundingMode: amountRounding,
    });
    return { row, preview };
  });

  const totalGross = computedList.reduce((s, c) => s + c.row.grossWeight, 0);
  const totalDed = computedList.reduce((s, c) => s + c.preview.deductionWeight, 0);
  const totalNet = computedList.reduce((s, c) => s + c.preview.netWeight, 0);
  const totalProductPaise = computedList.reduce((s, c) => s + c.preview.amountPaise, 0);

  const handleSave = async (proceed: boolean) => {
    setErrorMsg('');
    setSaving(true);
    try {
      await billsApi.saveCalculation(billId, {
        defaultDeductionPercent: Number(applyAllPct) || 5,
        weightPrecision: precision,
        weightRoundingMode: weightRounding,
        amountRoundingMode: amountRounding,
        rows: rows.map((r) => ({
          billItemId: r.billItemId,
          particulars: r.particulars,
          grossWeight: r.grossWeight,
          deductionPercent: Number(r.deductionPercent) || 0,
          manualNetWeight:
            r.isManualNet && r.manualNetWeight.trim() !== ''
              ? Number(r.manualNetWeight)
              : null,
          adjustmentNote: r.adjustmentNote.trim() || undefined,
          ratePaise: rupeesToPaise(r.rate),
        })),
      });

      if (proceed) {
        navigation.navigate('BillExpenses', { billId });
      } else {
        setSnackMsg('Calculation saved!');
      }
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const savedRates = settings?.savedRates || [525, 475, 350];

  if (loading) {
    return <AnimatedLoader message="Loading weight & rate..." />;
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <BillStepper
        current={2}
        onStepPress={(step) => {
          if (step === 1) navigation.navigate('BillEntry', { billId });
          if (step === 3) navigation.navigate('BillExpenses', { billId });
          if (step === 4) navigation.navigate('BillSummary', { billId });
        }}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

        {/* Auto-fetched Bill Header */}
        {bill ? (
          <View
            style={[
              styles.metaCard,
              { backgroundColor: palette.infoSoft, borderColor: palette.cardBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text variant="titleSmall" style={{ color: palette.primary, fontWeight: '800' }}>
                Bill #{bill.billNumber}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                {formatDisplayDate(bill.billDate)}
              </Text>
            </View>
            <Text variant="bodyMedium" style={{ color: palette.textPrimary, fontWeight: '600', marginTop: 2 }}>
              To: {bill.customerNameSnapshot} · Vehicle: {bill.vehicleNumber}
            </Text>
          </View>
        ) : null}

        {/* Per-Product Calculation Rows */}
        {computedList.map(({ row, preview }, idx) => (
          <View
            key={row.billItemId || idx}
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.cardBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text variant="titleMedium" style={{ fontWeight: '700', color: palette.textPrimary }}>
                {idx + 1}. {row.particulars}
              </Text>
              <Chip compact style={{ backgroundColor: palette.infoSoft }}>
                Gross: {row.grossWeight.toFixed(precision)} kg
              </Chip>
            </View>

            <View style={[styles.rowTwo, { marginTop: 10 }]}>
              <TextInput
                mode="outlined"
                dense
                label="Deduction %"
                value={row.deductionPercent}
                onChangeText={(v) =>
                  setRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, deductionPercent: v } : r))
                  )
                }
                keyboardType="decimal-pad"
                style={{ width: '48%' }}
              />
              <TextInput
                mode="outlined"
                dense
                label="Rate (₹/kg)"
                value={row.rate}
                onChangeText={(v) =>
                  setRows((prev) =>
                    prev.map((r, i) =>
                      i === idx ? { ...r, rate: formatIndianNumberInput(v) } : r
                    )
                  )
                }
                keyboardType="decimal-pad"
                style={{ width: '48%' }}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
              {savedRates.map((sr) => (
                <Chip
                  key={sr}
                  compact
                  style={{ marginRight: 6, backgroundColor: palette.surfaceVariant }}
                  onPress={() =>
                    setRows((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, rate: formatIndianNumberInput(String(sr)) } : r
                      )
                    )
                  }
                >
                  ₹{sr}
                </Chip>
              ))}
            </ScrollView>

            <View style={[styles.rowTwo, { marginTop: 10 }]}>
              <TextInput
                mode="outlined"
                dense
                label={`Net Wt (Auto: ${preview.autoNetWeight.toFixed(precision)})`}
                value={row.isManualNet ? row.manualNetWeight : preview.autoNetWeight.toFixed(precision)}
                onChangeText={(v) =>
                  setRows((prev) =>
                    prev.map((r, i) =>
                      i === idx ? { ...r, manualNetWeight: v, isManualNet: true } : r
                    )
                  )
                }
                keyboardType="decimal-pad"
                right={
                  preview.isNetWeightAdjusted ? (
                    <TextInput.Icon
                      icon="restore"
                      onPress={() =>
                        setRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, isManualNet: false, manualNetWeight: '', adjustmentNote: '' }
                              : r
                          )
                        )
                      }
                    />
                  ) : undefined
                }
                style={{ width: '100%' }}
              />
            </View>

            {preview.isNetWeightAdjusted ? (
              <View style={[styles.adjBadge, { backgroundColor: palette.warningSoft }]}>
                <Text variant="labelSmall" style={{ color: palette.warning, fontWeight: '700' }}>
                  Manually Adjusted (Auto: {preview.autoNetWeight.toFixed(precision)} kg → Manual:{' '}
                  {preview.netWeight.toFixed(precision)} kg)
                </Text>
              </View>
            ) : null}

            <View style={[styles.calcSummaryRow, { backgroundColor: palette.background }]}>
              <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                Ded: {preview.deductionWeight.toFixed(precision)} kg · Net:{' '}
                {preview.netWeight.toFixed(precision)} kg
              </Text>
              <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.primary }}>
                {formatINR(preview.amountPaise)}
              </Text>
            </View>
          </View>
        ))}

        {/* Grand Product Total */}
        <View style={[styles.totalCard, { backgroundColor: palette.primary }]}>
          <View>
            <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>
              Gross: {totalGross.toFixed(precision)} kg · Ded: {totalDed.toFixed(precision)} kg
            </Text>
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14, marginTop: 2 }}>
              Net Weight: {totalNet.toFixed(precision)} kg
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>Product Amount</Text>
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 20 }}>
              {formatINR(totalProductPaise)}
            </Text>
          </View>
        </View>

        <View style={[styles.rowTwo, { marginTop: 12 }]}>
          <Button
            mode="outlined"
            disabled={saving}
            onPress={() => void handleSave(false)}
            style={{ width: '48%', borderRadius: 12 }}
          >
            Save Calc
          </Button>
          <Button
            mode="contained"
            loading={saving}
            disabled={saving}
            icon="arrow-right"
            contentStyle={{ flexDirection: 'row-reverse' }}
            onPress={() => void handleSave(true)}
            style={{ width: '48%', borderRadius: 12 }}
          >
            Next: Expenses
          </Button>
        </View>
      </ScrollView>

      <Snackbar visible={!!snackMsg} onDismiss={() => setSnackMsg('')} duration={2500}>
        {snackMsg}
      </Snackbar>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 12, paddingBottom: 36, maxWidth: 680, width: '100%', alignSelf: 'center' },
  metaCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  sectionTitle: { fontWeight: '700', marginBottom: 8 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  rowTwo: { flexDirection: 'row', justifyContent: 'space-between' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { marginTop: 10, marginBottom: 6 },
  adjBadge: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 8,
  },
  calcSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    marginTop: 10,
  },
  totalCard: {
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
