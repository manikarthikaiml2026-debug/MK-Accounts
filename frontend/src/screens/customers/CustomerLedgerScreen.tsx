import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Chip,
  Dialog,
  Portal,
  SegmentedButtons,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { customersApi, paymentsApi } from '../../api/customersApi';
import { getApiErrorMessage } from '../../api/client';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import { ErrorBanner } from '../../components/ErrorBanner';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { CustomerLedgerResponse, PaymentMethod } from '../../types/api';
import { makeClientRequestId, rupeesToPaise } from '../../utils/calculation';
import {
  formatDateInputMask,
  formatDisplayDate,
  formatIndianNumberInput,
  formatINR,
  parseDMYToISO,
  toDMYDateInput,
} from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'CustomerLedger'>;

export const CustomerLedgerScreen: React.FC<Props> = ({ route }) => {
  const { customerId } = route.params;
  const { palette } = useAppTheme();

  const [ledger, setLedger] = useState<CustomerLedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');

  // Simple inline Add Payment Dialog
  const [payVisible, setPayVisible] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(toDMYDateInput(new Date()));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  // Interest / Adjustment Dialog
  const [adjVisible, setAdjVisible] = useState(false);
  const [adjType, setAdjType] = useState<'interest' | 'adjustment'>('interest');
  const [adjDir, setAdjDir] = useState<'debit' | 'credit'>('debit');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDate, setAdjDate] = useState(toDMYDateInput(new Date()));
  const [adjDesc, setAdjDesc] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [savingAdj, setSavingAdj] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const data = await customersApi.getLedger(customerId);
      setLedger(data);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [customerId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddPayment = async () => {
    const amountPaise = rupeesToPaise(payAmount);
    if (amountPaise <= 0) {
      setErrorMsg('Enter a payment amount greater than zero.');
      return;
    }
    const isoDate = parseDMYToISO(payDate);
    if (!isoDate) {
      setErrorMsg('Enter a valid Payment Date (DD/MM/YYYY).');
      return;
    }
    setSavingPay(true);
    try {
      await paymentsApi.create({
        customerId,
        paymentDate: isoDate,
        amountPaise,
        method: payMethod,
        referenceNumber: payRef.trim() || undefined,
        clientRequestId: makeClientRequestId('pay'),
      });
      setPayAmount('');
      setPayRef('');
      setPayVisible(false);
      setSnackMsg('Payment added & balance updated.');
      void load();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setSavingPay(false);
    }
  };

  const handleAddAdjustment = async () => {
    const amountPaise = rupeesToPaise(adjAmount);
    if (amountPaise <= 0) {
      setErrorMsg('Enter an amount greater than zero.');
      return;
    }
    if (!adjDesc.trim() || !adjReason.trim()) {
      setErrorMsg('Description and reason are required.');
      return;
    }
    const isoDate = parseDMYToISO(adjDate);
    if (!isoDate) {
      setErrorMsg('Enter a valid Date (DD/MM/YYYY).');
      return;
    }
    setSavingAdj(true);
    try {
      await customersApi.addAdjustment(customerId, {
        entryType: adjType,
        direction: adjDir,
        amountPaise,
        entryDate: isoDate,
        description: adjDesc.trim(),
        reason: adjReason.trim(),
      });
      setAdjAmount('');
      setAdjDesc('');
      setAdjReason('');
      setAdjVisible(false);
      setSnackMsg('Entry added to balance.');
      void load();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setSavingAdj(false);
    }
  };

  if (loading || !ledger) {
    return errorMsg ? (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ErrorBanner message={errorMsg} onRetry={() => void load()} />
      </View>
    ) : (
      <AnimatedLoader message="Loading customer ledger..." />
    );
  }

  const { customer, summary, entries } = ledger;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

      <View style={[styles.heroCard, { backgroundColor: palette.primary }]}>
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }}>
          {customer.name} {customer.phone ? `· ${customer.phone}` : ''}
        </Text>
        <Text style={{ color: '#FFFFFF', fontSize: 30, fontWeight: '800', marginVertical: 4 }}>
          {formatINR(summary.closingBalancePaise)}
        </Text>
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '700' }}>
          Outstanding Balance
        </Text>

        <View style={styles.heroStats}>
          <View>
            <Text style={styles.heroStatLbl}>Total Billed</Text>
            <Text style={styles.heroStatVal}>{formatINR(summary.totalBilledPaise)}</Text>
          </View>
          <View>
            <Text style={styles.heroStatLbl}>Interest/Adj</Text>
            <Text style={styles.heroStatVal}>{formatINR(summary.totalInterestAdjustmentsPaise)}</Text>
          </View>
          <View>
            <Text style={styles.heroStatLbl}>Total Paid</Text>
            <Text style={styles.heroStatVal}>{formatINR(summary.totalPaymentsPaise)}</Text>
          </View>
        </View>
      </View>

      <View style={styles.btnRow}>
        <Button
          mode="contained"
          icon="cash-plus"
          onPress={() => setPayVisible(true)}
          style={{ width: '48.5%', borderRadius: 12 }}
        >
          Payment Received
        </Button>
        <Button
          mode="outlined"
          icon="percent"
          onPress={() => setAdjVisible(true)}
          style={{ width: '48.5%', borderRadius: 12 }}
        >
          Interest / Adjust
        </Button>
      </View>

      <Text variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 12 }}>
        Use Payment Received to record amounts paid directly without a vehicle or bill — it automatically reduces the Outstanding Balance.
      </Text>

      <Text variant="titleMedium" style={[styles.sectionTitle, { color: palette.textPrimary }]}>
        Transaction History ({entries.length})
      </Text>

      {entries.map((e) => {
        const isDebit = e.debitPaise > 0;
        const billObj = e.billId;
        const payObj = e.paymentId;
        const detailTitle = billObj
          ? `Bill #${billObj.billNumber}${billObj.vehicleNumber ? ` · ${billObj.vehicleNumber}` : ''}`
          : e.description;
        const subMethod = payObj
          ? `${payObj.method.replace('_', ' ').toUpperCase()}${payObj.referenceNumber ? ` · ${payObj.referenceNumber}` : ''}`
          : e.reason || '';

        return (
          <View
            key={e._id}
            style={[
              styles.entryCard,
              { backgroundColor: palette.surface, borderColor: palette.cardBorder },
            ]}
          >
            <View style={{ flex: 1, marginRight: 8 }}>
              <View style={styles.rowStart}>
                <Chip compact style={{ marginRight: 6, backgroundColor: palette.surfaceVariant }}>
                  {e.entryType.toUpperCase()}
                </Chip>
                <Text variant="bodySmall" style={{ color: palette.textSecondary, fontWeight: '600' }}>
                  {formatDisplayDate(e.entryDate)}
                </Text>
              </View>
              <Text variant="bodyMedium" style={{ fontWeight: '700', color: palette.textPrimary, marginTop: 4 }}>
                {detailTitle}
              </Text>
              {subMethod ? (
                <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                  {subMethod}
                </Text>
              ) : null}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text
                variant="titleSmall"
                style={{
                  fontWeight: '800',
                  color: isDebit ? palette.danger : palette.success,
                }}
              >
                {isDebit ? `+${formatINR(e.debitPaise)}` : `−${formatINR(e.creditPaise)}`}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textSecondary, fontWeight: '700', marginTop: 2 }}>
                Outstanding: {formatINR(e.balanceAfterPaise)}
              </Text>
            </View>
          </View>
        );
      })}

      {entries.length === 0 ? (
        <Text style={{ textAlign: 'center', color: palette.textSecondary, marginVertical: 20 }}>
          No entries yet.
        </Text>
      ) : null}

      <Portal>
        <Dialog visible={payVisible} onDismiss={() => setPayVisible(false)}>
          <Dialog.Title>Add Payment Received</Dialog.Title>
          <Dialog.Content>
            <TextInput
              mode="outlined"
              label="Amount (₹) *"
              value={payAmount}
              onChangeText={(v) => setPayAmount(formatIndianNumberInput(v))}
              keyboardType="decimal-pad"
              style={styles.input}
            />
            <TextInput
              mode="outlined"
              label="Date (DD/MM/YYYY)"
              value={payDate}
              onChangeText={(v) => setPayDate(formatDateInputMask(v))}
              placeholder="DD/MM/YYYY"
              keyboardType="number-pad"
              style={styles.input}
            />
            <SegmentedButtons
              value={payMethod}
              onValueChange={(v) => setPayMethod(v as PaymentMethod)}
              density="small"
              buttons={[
                { value: 'cash', label: 'Cash' },
                { value: 'upi', label: 'UPI' },
                { value: 'bank_transfer', label: 'Bank' },
              ]}
              style={{ marginBottom: 10 }}
            />
            <TextInput
              mode="outlined"
              label="Reference / Note (Optional)"
              value={payRef}
              onChangeText={setPayRef}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setPayVisible(false)}>Cancel</Button>
            <Button mode="contained" loading={savingPay} onPress={() => void handleAddPayment()}>
              Save Payment
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={adjVisible} onDismiss={() => setAdjVisible(false)}>
          <Dialog.Title>Interest / Adjustment</Dialog.Title>
          <Dialog.Content>
            <SegmentedButtons
              value={adjType}
              onValueChange={(v) => setAdjType(v as 'interest' | 'adjustment')}
              density="small"
              buttons={[
                { value: 'interest', label: 'Interest' },
                { value: 'adjustment', label: 'Adjustment' },
              ]}
              style={{ marginBottom: 10 }}
            />
            <SegmentedButtons
              value={adjDir}
              onValueChange={(v) => setAdjDir(v as 'debit' | 'credit')}
              density="small"
              buttons={[
                { value: 'debit', label: 'Add (+)' },
                { value: 'credit', label: 'Subtract (−)' },
              ]}
              style={{ marginBottom: 10 }}
            />
            <TextInput
              mode="outlined"
              label="Amount (₹) *"
              value={adjAmount}
              onChangeText={(v) => setAdjAmount(formatIndianNumberInput(v))}
              keyboardType="decimal-pad"
              style={styles.input}
            />
            <TextInput
              mode="outlined"
              label="Date (DD/MM/YYYY)"
              value={adjDate}
              onChangeText={(v) => setAdjDate(formatDateInputMask(v))}
              placeholder="DD/MM/YYYY"
              keyboardType="number-pad"
              style={styles.input}
            />
            <TextInput
              mode="outlined"
              label="Note *"
              value={adjDesc}
              onChangeText={setAdjDesc}
              style={styles.input}
            />
            <TextInput
              mode="outlined"
              label="Reason *"
              value={adjReason}
              onChangeText={setAdjReason}
              placeholder="Short reason"
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setAdjVisible(false)}>Cancel</Button>
            <Button mode="contained" loading={savingAdj} onPress={() => void handleAddAdjustment()}>
              Save
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Snackbar visible={!!snackMsg} onDismiss={() => setSnackMsg('')} duration={2500}>
        {snackMsg}
      </Snackbar>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  content: { padding: 12, paddingBottom: 36, maxWidth: 680, width: '100%', alignSelf: 'center' },
  heroCard: { borderRadius: 18, padding: 18, marginBottom: 12 },
  heroStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
    marginTop: 12,
    paddingTop: 10,
  },
  heroStatLbl: { color: 'rgba(255,255,255,0.75)', fontSize: 11 },
  heroStatVal: { color: '#FFFFFF', fontWeight: '700', fontSize: 14, marginTop: 1 },
  btnRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  sectionTitle: { fontWeight: '700', marginBottom: 8 },
  entryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
  rowStart: { flexDirection: 'row', alignItems: 'center' },
  input: { marginBottom: 10 },
});
