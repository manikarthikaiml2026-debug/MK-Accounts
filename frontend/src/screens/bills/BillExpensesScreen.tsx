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
  IconButton,
  SegmentedButtons,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { billsApi } from '../../api/billsApi';
import { customersApi, paymentsApi } from '../../api/customersApi';
import { getApiErrorMessage } from '../../api/client';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import { BillStepper } from '../../components/BillStepper';
import { ErrorBanner } from '../../components/ErrorBanner';
import { useSettings } from '../../context/SettingsContext';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { ExpenseTreatment, FullTransactionPayload, PaymentMethod } from '../../types/api';
import { billSessionCache } from '../../utils/billSessionCache';
import {
  applyExpenseTreatment,
  makeClientRequestId,
  paiseToRupeesString,
  rupeesToPaise,
} from '../../utils/calculation';
import { formatIndianNumberInput, formatINR, parseNumberInput } from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'BillExpenses'>;

interface ExtraExpenseRow {
  localId: string;
  name: string;
  quantity: string;
  rate: string;
  amount: string;
  description: string;
}

export const BillExpensesScreen: React.FC<Props> = ({ route, navigation }) => {
  const { billId } = route.params;
  const { settings } = useSettings();
  const { palette } = useAppTheme();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');

  const [billNumber, setBillNumber] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [billDateIso, setBillDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [productAmountPaise, setProductAmountPaise] = useState(0);
  const [previousBalancePaise, setPreviousBalancePaise] = useState(0);
  const [alreadyPaidOnBillPaise, setAlreadyPaidOnBillPaise] = useState(0);
  const [amountReceivedInput, setAmountReceivedInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank_transfer');
  const [paymentNote, setPaymentNote] = useState('');
  const [existingInterestPaise, setExistingInterestPaise] = useState(0);
  const [additionalInterestInput, setAdditionalInterestInput] = useState('');
  const [interestNote, setInterestNote] = useState('');
  const [expenseTreatment, setExpenseTreatment] = useState<ExpenseTreatment>(
    settings?.defaultExpenseTreatment || 'add'
  );

  // 4 Fixed Expenses
  const [iceQty, setIceQty] = useState('');
  const [iceRate, setIceRate] = useState(
    paiseToRupeesString(settings?.defaultExpenseRates?.iceRatePaise ?? 8000) || '80'
  );
  const [iceAmount, setIceAmount] = useState('');

  const [boysCount, setBoysCount] = useState('');
  const [boysRate, setBoysRate] = useState(
    paiseToRupeesString(settings?.defaultExpenseRates?.packingBoyRatePaise ?? 110000) || '1,100'
  );
  const [boysAmount, setBoysAmount] = useState('');

  const [gumastaAmount, setGumastaAmount] = useState('');
  const [vehicleAmount, setVehicleAmount] = useState('');
  const [farmerCuttingAmount, setFarmerCuttingAmount] = useState('');

  // Unlimited Additional Expenses
  const [extras, setExtras] = useState<ExtraExpenseRow[]>([]);

  const applyPayload = useCallback(
    (full: FullTransactionPayload) => {
      setBillNumber(full.bill.billNumber);
      const cId =
        typeof full.bill.customerId === 'object' ? full.bill.customerId._id : full.bill.customerId;
      setCustomerId(cId);
      setBillDateIso(new Date(full.bill.billDate).toISOString().slice(0, 10));
      setProductAmountPaise(full.bill.productAmountPaise);
      setPreviousBalancePaise(full.accountSummary.openingBalancePaise);
      setAlreadyPaidOnBillPaise(full.accountSummary.paymentsReceivedPaise);
      setExistingInterestPaise(full.accountSummary.interestAndAdjustmentsPaise);
      setExpenseTreatment(full.bill.expenseTreatment || settings?.defaultExpenseTreatment || 'add');
      setFarmerCuttingAmount(
        full.bill.farmerCuttingPaise ? paiseToRupeesString(full.bill.farmerCuttingPaise) : ''
      );

      const exps = full.expenses;
      const ice = exps.find((e) => e.category === 'ice');
      if (ice) {
        setIceQty(ice.quantity ? String(ice.quantity) : '');
        setIceRate(ice.ratePaise ? paiseToRupeesString(ice.ratePaise) : '');
        setIceAmount(paiseToRupeesString(ice.amountPaise));
      }
      const boys = exps.find((e) => e.category === 'packing_boys');
      if (boys) {
        setBoysCount(boys.quantity ? String(boys.quantity) : '');
        setBoysRate(boys.ratePaise ? paiseToRupeesString(boys.ratePaise) : '');
        setBoysAmount(paiseToRupeesString(boys.amountPaise));
      }
      const gum = exps.find((e) => e.category === 'gumasta');
      if (gum) setGumastaAmount(paiseToRupeesString(gum.amountPaise));
      const veh = exps.find((e) => e.category === 'vehicle');
      if (veh) setVehicleAmount(paiseToRupeesString(veh.amountPaise));

      setExtras(
        exps
          .filter((e) => e.category === 'additional')
          .map((e) => ({
            localId: makeClientRequestId('exp'),
            name: e.name,
            quantity: e.quantity ? String(e.quantity) : '',
            rate: e.ratePaise ? paiseToRupeesString(e.ratePaise) : '',
            amount: paiseToRupeesString(e.amountPaise),
            description: e.description || '',
          }))
      );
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

  // Android hardware Back button always returns to Step 2 (Weight & Rate)
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      navigation.navigate('BillCalculation', { billId });
      return true;
    });
    return () => sub.remove();
  }, [billId, navigation]);

  const recomputePair = (qty: string, rate: string) => {
    if (qty.trim() === '' || rate.trim() === '') return '';
    const q = parseNumberInput(qty);
    const r = parseNumberInput(rate);
    if (!Number.isFinite(q) || !Number.isFinite(r)) return '';
    return formatIndianNumberInput(String(Math.round(q * r)));
  };

  const icePaise = rupeesToPaise(iceAmount);
  const boysPaise = rupeesToPaise(boysAmount);
  const gumastaPaise = rupeesToPaise(gumastaAmount);
  const vehiclePaise = rupeesToPaise(vehicleAmount);
  const extrasPaise = extras.reduce((s, e) => s + rupeesToPaise(e.amount), 0);
  const totalExpensesPaise = icePaise + boysPaise + gumastaPaise + vehiclePaise + extrasPaise;
  const farmerCuttingPaise = Math.max(0, rupeesToPaise(farmerCuttingAmount));
  const subtotalBeforeCuttingPaise = applyExpenseTreatment(
    productAmountPaise,
    totalExpensesPaise,
    expenseTreatment
  );
  const finalTransactionPaise = applyExpenseTreatment(
    productAmountPaise,
    totalExpensesPaise,
    expenseTreatment,
    farmerCuttingPaise
  );
  const totalBalancePaise = finalTransactionPaise + previousBalancePaise;
  const newAmountReceivedPaise = rupeesToPaise(amountReceivedInput);
  const totalReceivedPaise = alreadyPaidOnBillPaise + newAmountReceivedPaise;
  const remainingBalancePaise = totalBalancePaise - totalReceivedPaise;
  const enteredInterestPaise = rupeesToPaise(additionalInterestInput);
  const effectiveInterestPaise =
    additionalInterestInput.trim() !== '' ? enteredInterestPaise : existingInterestPaise;
  const finalBalancePaise = remainingBalancePaise + effectiveInterestPaise;

  const handleSave = async (proceed: boolean) => {
    setErrorMsg('');
    setSaving(true);
    try {
      const expenseList = [
        {
          category: 'ice' as const,
          name: 'Ice',
          quantity: iceQty.trim() ? Number(iceQty) : null,
          ratePaise: iceRate.trim() ? rupeesToPaise(iceRate) : null,
          amountPaise: icePaise,
          isFixed: true,
        },
        {
          category: 'packing_boys' as const,
          name: 'Packing Boys',
          quantity: boysCount.trim() ? Number(boysCount) : null,
          ratePaise: boysRate.trim() ? rupeesToPaise(boysRate) : null,
          amountPaise: boysPaise,
          isFixed: true,
        },
        {
          category: 'gumasta' as const,
          name: 'Gumasta',
          amountPaise: gumastaPaise,
          description: 'Manual',
          isFixed: true,
        },
        {
          category: 'vehicle' as const,
          name: 'Vehicle',
          amountPaise: vehiclePaise,
          description: 'Manual',
          isFixed: true,
        },
        ...extras
          .filter((e) => e.name.trim().length > 0)
          .map((e) => ({
            category: 'additional' as const,
            name: e.name.trim(),
            quantity: e.quantity.trim() ? Number(e.quantity) : null,
            ratePaise: e.rate.trim() ? rupeesToPaise(e.rate) : null,
            amountPaise: rupeesToPaise(e.amount),
            description: e.description.trim() || undefined,
            isFixed: false,
          })),
      ];

      await billsApi.saveExpenses(billId, {
        expenseTreatment,
        farmerCuttingPaise,
        expenses: expenseList,
      });

      // Record any newly entered Amount Received safely (idempotent key prevents duplicates)
      if (customerId && newAmountReceivedPaise > 0) {
        await paymentsApi.create({
          customerId,
          billId,
          paymentDate: billDateIso,
          amountPaise: newAmountReceivedPaise,
          method: paymentMethod,
          referenceNumber: paymentNote.trim() || undefined,
          description: `Received with Bill #${billNumber}`,
          clientRequestId: `bill_pay_${billId}_${newAmountReceivedPaise}_${(paymentNote.trim() || 'none').replace(/\s+/g, '_')}`,
        });
        setAlreadyPaidOnBillPaise((p) => p + newAmountReceivedPaise);
        setAmountReceivedInput('');
      }

      // Record Additional Interest if entered (upserted cleanly per billId to prevent duplicates)
      if (customerId && additionalInterestInput.trim() !== '' && enteredInterestPaise > 0) {
        const note = interestNote.trim() || `Additional Interest (Bill #${billNumber})`;
        await customersApi.addAdjustment(customerId, {
          entryType: 'interest',
          direction: 'debit',
          amountPaise: enteredInterestPaise,
          entryDate: billDateIso,
          description: note,
          reason: note,
          billId,
        });
        setExistingInterestPaise(enteredInterestPaise);
        setAdditionalInterestInput('');
      }

      // Always refresh cached bill summary when proceeding so Step 4 shows updated payment & interest instantly!
      if (newAmountReceivedPaise > 0 || (additionalInterestInput.trim() !== '' && enteredInterestPaise > 0)) {
        const refreshed = await billsApi.getById(billId);
        setPreviousBalancePaise(refreshed.accountSummary.openingBalancePaise);
        setAlreadyPaidOnBillPaise(refreshed.accountSummary.paymentsReceivedPaise);
        setExistingInterestPaise(refreshed.accountSummary.interestAndAdjustmentsPaise);
      }

      if (proceed) {
        navigation.navigate('BillSummary', { billId });
      } else {
        setSnackMsg('Expenses & balance saved!');
      }
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <AnimatedLoader message="Loading expenses..." />;
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <BillStepper
        current={3}
        onStepPress={(step) => {
          if (step === 1) navigation.navigate('BillEntry', { billId });
          if (step === 2) navigation.navigate('BillCalculation', { billId });
          if (step === 4) navigation.navigate('BillSummary', { billId });
        }}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

        {/* Fixed Expense 1: Ice */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
            Fixed Expenses — Bill #{billNumber}
          </Text>

          <Text variant="labelLarge" style={styles.expHeading}>1. Ice</Text>
          <View style={styles.rowThree}>
            <TextInput
              mode="outlined"
              dense
              label="Qty"
              value={iceQty}
              onChangeText={(v) => {
                setIceQty(v);
                setIceAmount(recomputePair(v, iceRate));
              }}
              keyboardType="decimal-pad"
              style={{ width: '27%' }}
            />
            <TextInput
              mode="outlined"
              dense
              label="Rate (₹)"
              value={iceRate}
              onChangeText={(v) => {
                const formatted = formatIndianNumberInput(v);
                setIceRate(formatted);
                setIceAmount(recomputePair(iceQty, formatted));
              }}
              keyboardType="decimal-pad"
              style={{ width: '32%' }}
            />
            <TextInput
              mode="outlined"
              dense
              label="Total (₹)"
              value={iceAmount}
              onChangeText={(v) => setIceAmount(formatIndianNumberInput(v))}
              keyboardType="decimal-pad"
              style={{ width: '36%' }}
            />
          </View>

          <Text variant="labelLarge" style={[styles.expHeading, { marginTop: 14 }]}>2. Packing Boys</Text>
          <View style={styles.rowThree}>
            <TextInput
              mode="outlined"
              dense
              label="Workers"
              value={boysCount}
              onChangeText={(v) => {
                setBoysCount(v);
                setBoysAmount(recomputePair(v, boysRate));
              }}
              keyboardType="decimal-pad"
              style={{ width: '27%' }}
            />
            <TextInput
              mode="outlined"
              dense
              label="Rate (₹)"
              value={boysRate}
              onChangeText={(v) => {
                const formatted = formatIndianNumberInput(v);
                setBoysRate(formatted);
                setBoysAmount(recomputePair(boysCount, formatted));
              }}
              keyboardType="decimal-pad"
              style={{ width: '32%' }}
            />
            <TextInput
              mode="outlined"
              dense
              label="Total (₹)"
              value={boysAmount}
              onChangeText={(v) => setBoysAmount(formatIndianNumberInput(v))}
              keyboardType="decimal-pad"
              style={{ width: '36%' }}
            />
          </View>

          <View style={[styles.rowTwo, { marginTop: 14 }]}>
            <TextInput
              mode="outlined"
              dense
              label="3. Gumasta (₹)"
              value={gumastaAmount}
              onChangeText={(v) => setGumastaAmount(formatIndianNumberInput(v))}
              keyboardType="decimal-pad"
              style={{ width: '48%' }}
            />
            <TextInput
              mode="outlined"
              dense
              label="4. Vehicle (₹)"
              value={vehicleAmount}
              onChangeText={(v) => setVehicleAmount(formatIndianNumberInput(v))}
              keyboardType="decimal-pad"
              style={{ width: '48%' }}
            />
          </View>
        </View>

        {/* Additional Expenses */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
          <View style={styles.rowBetween}>
            <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary, marginBottom: 0 }]}>
              Additional Expenses
            </Text>
            <Button
              mode="contained-tonal"
              compact
              icon="plus"
              onPress={() =>
                setExtras((prev) => [
                  ...prev,
                  {
                    localId: makeClientRequestId('exp'),
                    name: '',
                    quantity: '',
                    rate: '',
                    amount: '',
                    description: '',
                  },
                ])
              }
            >
              Add Expense
            </Button>
          </View>

          {extras.length === 0 ? (
            <Text variant="bodySmall" style={{ color: palette.textSecondary, marginTop: 8 }}>
              Optional: Diesel, Loading Charges, Transport, Labour, Other Charges.
            </Text>
          ) : null}

          {extras.map((ex, idx) => (
            <View
              key={ex.localId}
              style={[
                styles.extraCard,
                { backgroundColor: palette.background, borderColor: palette.cardBorder },
              ]}
            >
              <View style={styles.rowBetween}>
                <TextInput
                  mode="outlined"
                  dense
                  label="Expense Name *"
                  value={ex.name}
                  onChangeText={(v) =>
                    setExtras((prev) => prev.map((r, i) => (i === idx ? { ...r, name: v } : r)))
                  }
                  placeholder="e.g. Diesel"
                  style={{ flex: 1, marginRight: 6 }}
                />
                <IconButton
                  icon="delete-outline"
                  iconColor={palette.danger}
                  size={20}
                  onPress={() => setExtras((prev) => prev.filter((_, i) => i !== idx))}
                />
              </View>
              <View style={[styles.rowThree, { marginTop: 8 }]}>
                <TextInput
                  mode="outlined"
                  dense
                  label="Qty"
                  value={ex.quantity}
                  onChangeText={(v) =>
                    setExtras((prev) =>
                      prev.map((r, i) =>
                        i === idx
                          ? { ...r, quantity: v, amount: recomputePair(v, r.rate) || r.amount }
                          : r
                      )
                    )
                  }
                  keyboardType="decimal-pad"
                  style={{ width: '27%' }}
                />
                <TextInput
                  mode="outlined"
                  dense
                  label="Rate (₹)"
                  value={ex.rate}
                  onChangeText={(v) => {
                    const formatted = formatIndianNumberInput(v);
                    setExtras((prev) =>
                      prev.map((r, i) =>
                        i === idx
                          ? {
                              ...r,
                              rate: formatted,
                              amount: recomputePair(r.quantity, formatted) || r.amount,
                            }
                          : r
                      )
                    );
                  }}
                  keyboardType="decimal-pad"
                  style={{ width: '32%' }}
                />
                <TextInput
                  mode="outlined"
                  dense
                  label="Amount (₹)"
                  value={ex.amount}
                  onChangeText={(v) => {
                    const formatted = formatIndianNumberInput(v);
                    setExtras((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, amount: formatted } : r))
                    );
                  }}
                  keyboardType="decimal-pad"
                  style={{ width: '36%' }}
                />
              </View>
              <TextInput
                mode="outlined"
                dense
                label="Description (Optional)"
                value={ex.description}
                onChangeText={(v) =>
                  setExtras((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, description: v } : r))
                  )
                }
                style={{ marginTop: 8 }}
              />
            </View>
          ))}
        </View>

        {/* Expense Treatment */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
            Expense Treatment
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 10 }}>
            Choose how total expenses affect this transaction amount.
          </Text>
          <SegmentedButtons
            value={expenseTreatment}
            onValueChange={(v) => setExpenseTreatment(v as ExpenseTreatment)}
            buttons={[
              { value: 'add', label: 'Add (+)' },
              { value: 'deduct', label: 'Deduct (−)' },
              { value: 'separate', label: 'Separate' },
            ]}
          />
        </View>

        {/* Farmer Cutting (Optional Deduction after Product + Expenses) */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
            Farmer Cutting (Optional Deduction)
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 10 }}>
            Deducted from total after expenses. Example: ₹5,15,000 − ₹3,000 = ₹5,12,000.
          </Text>
          <TextInput
            mode="outlined"
            dense
            label="Farmer Cutting (₹)"
            value={farmerCuttingAmount}
            onChangeText={(v) => setFarmerCuttingAmount(formatIndianNumberInput(v))}
            keyboardType="decimal-pad"
            placeholder="e.g. 3,000"
          />
        </View>

        {/* Summary Card */}
        <View style={[styles.summaryCard, { backgroundColor: palette.primary, borderColor: palette.gold, borderWidth: 1.2 }]}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLbl}>Product Amount</Text>
            <Text style={styles.summaryVal}>{formatINR(productAmountPaise)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLbl}>
              {expenseTreatment === 'deduct'
                ? 'Less: Total Expenses'
                : expenseTreatment === 'add'
                ? 'Add: Total Expenses'
                : 'Expenses (Separate)'}
            </Text>
            <Text style={[styles.summaryVal, { color: palette.goldLight }]}>
              {expenseTreatment === 'deduct'
                ? `−${formatINR(totalExpensesPaise)}`
                : expenseTreatment === 'add'
                ? `+${formatINR(totalExpensesPaise)}`
                : formatINR(totalExpensesPaise)}
            </Text>
          </View>
          {farmerCuttingPaise > 0 ? (
            <>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLbl}>Subtotal (Before Cutting)</Text>
                <Text style={styles.summaryVal}>{formatINR(subtotalBeforeCuttingPaise)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLbl}>Less: Farmer Cutting</Text>
                <Text style={[styles.summaryVal, { color: '#FCD34D' }]}>
                  −{formatINR(farmerCuttingPaise)}
                </Text>
              </View>
            </>
          ) : null}
          <View style={[styles.summaryRow, styles.summaryGrand]}>
            <Text style={styles.grandLbl}>Today's Total Amount</Text>
            <Text style={[styles.grandVal, { color: palette.goldLight }]}>
              {formatINR(finalTransactionPaise)}
            </Text>
          </View>
        </View>

        {/* Account Balance Section — Exact Sheet Order */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.cardBorder, marginTop: 12 },
          ]}
        >
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
            Account Balance (Carries Forward to Next Bill)
          </Text>

          <View style={styles.summaryRow}>
            <Text style={{ color: palette.textSecondary }}>Today's Total Amount</Text>
            <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
              {formatINR(finalTransactionPaise)}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={{ color: palette.textSecondary }}>Previous Balance (O.B)</Text>
            <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
              {formatINR(previousBalancePaise)}
            </Text>
          </View>
          <View
            style={[
              styles.summaryRow,
              {
                borderTopWidth: 1,
                borderTopColor: palette.cardBorder,
                paddingTop: 6,
                marginBottom: 10,
              },
            ]}
          >
            <Text style={{ fontWeight: '700', color: palette.textPrimary }}>Total Balance</Text>
            <Text style={{ fontWeight: '800', color: palette.primary, fontSize: 16 }}>
              {formatINR(totalBalancePaise)}
            </Text>
          </View>

          {alreadyPaidOnBillPaise > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={{ color: palette.success, fontWeight: '600' }}>
                Amount Received Today (Saved)
              </Text>
              <Text style={{ color: palette.success, fontWeight: '700' }}>
                −{formatINR(alreadyPaidOnBillPaise)}
              </Text>
            </View>
          ) : null}

          <TextInput
            mode="outlined"
            dense
            label="Amount Received Today (₹)"
            value={amountReceivedInput}
            onChangeText={(v) => setAmountReceivedInput(formatIndianNumberInput(v))}
            keyboardType="decimal-pad"
            placeholder="e.g. 43,00,000"
            style={{ marginBottom: 8 }}
          />

          <SegmentedButtons
            value={paymentMethod}
            onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}
            density="small"
            buttons={[
              { value: 'bank_transfer', label: 'Bank' },
              { value: 'cash', label: 'Cash' },
              { value: 'upi', label: 'UPI' },
            ]}
            style={{ marginBottom: 8 }}
          />

          <TextInput
            mode="outlined"
            dense
            label="Payment Note (e.g. SBI A/c)"
            value={paymentNote}
            onChangeText={setPaymentNote}
            style={{ marginBottom: 10 }}
          />

          <View
            style={[
              styles.summaryRow,
              {
                backgroundColor: palette.infoSoft,
                padding: 10,
                borderRadius: 10,
                marginBottom: 12,
              },
            ]}
          >
            <Text style={{ fontWeight: '700', color: palette.primary, fontSize: 14 }}>
              Remaining Balance
            </Text>
            <Text style={{ fontWeight: '800', color: palette.primary, fontSize: 17 }}>
              {formatINR(remainingBalancePaise)}
            </Text>
          </View>

          {/* Additional Interest (Optional) */}
          {existingInterestPaise > 0 && additionalInterestInput.trim() === '' ? (
            <View style={styles.summaryRow}>
              <Text style={{ color: palette.warning, fontWeight: '600' }}>
                Additional Interest (Saved)
              </Text>
              <Text style={{ color: palette.warning, fontWeight: '700' }}>
                +{formatINR(existingInterestPaise)}
              </Text>
            </View>
          ) : null}

          <TextInput
            mode="outlined"
            dense
            label="Additional Interest (₹, Optional)"
            value={additionalInterestInput}
            onChangeText={(v) => setAdditionalInterestInput(formatIndianNumberInput(v))}
            keyboardType="decimal-pad"
            placeholder="e.g. 35,000"
            style={{ marginBottom: 8 }}
          />

          <TextInput
            mode="outlined"
            dense
            label="Interest Note (e.g. November month OD Interest)"
            value={interestNote}
            onChangeText={setInterestNote}
            style={{ marginBottom: 12 }}
          />

          <View
            style={[
              styles.summaryRow,
              {
                backgroundColor: palette.dangerSoft,
                padding: 12,
                borderRadius: 12,
                marginBottom: 0,
              },
            ]}
          >
            <Text style={{ fontWeight: '800', color: palette.danger, fontSize: 15 }}>
              Final Balance (Next Bill O.B)
            </Text>
            <Text style={{ fontWeight: '800', color: palette.danger, fontSize: 19 }}>
              {formatINR(finalBalancePaise)}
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
            Save Expenses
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
            Next: Summary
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
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  sectionTitle: { fontWeight: '700', marginBottom: 10 },
  expHeading: { fontWeight: '600', marginBottom: 6 },
  rowTwo: { flexDirection: 'row', justifyContent: 'space-between' },
  rowThree: { flexDirection: 'row', justifyContent: 'space-between' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  extraCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    marginTop: 10,
  },
  summaryCard: { borderRadius: 16, padding: 16 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  summaryLbl: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  summaryVal: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  summaryGrand: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.28)',
    paddingTop: 8,
    marginTop: 4,
    marginBottom: 0,
  },
  grandLbl: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  grandVal: { color: '#FFFFFF', fontWeight: '800', fontSize: 20 },
});
