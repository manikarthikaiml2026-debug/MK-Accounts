import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Chip,
  Dialog,
  Divider,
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
import { FadeSlideIn } from '../../components/FadeSlideIn';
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
import { customerCache } from '../../utils/storage';

type Props = NativeStackScreenProps<RootStackParamList, 'CustomerLedger'>;

export const CustomerLedgerScreen: React.FC<Props> = ({ route, navigation }) => {
  const { customerId } = route.params;
  const { palette } = useAppTheme();

  const [ledger, setLedger] = useState<CustomerLedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');

  // Inline Today's Payment Received (reduces directly from Outstanding Balance)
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

  const load = useCallback(
    async (isRefresh = false) => {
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
    },
    [customerId]
  );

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
    setErrorMsg('');
    setSavingPay(true);
    try {
      await paymentsApi.create({
        customerId,
        paymentDate: isoDate,
        amountPaise,
        method: payMethod,
        referenceNumber: payRef.trim() || undefined,
        description: 'Payment Received',
        clientRequestId: makeClientRequestId('pay'),
      });
      setPayAmount('');
      setPayRef('');
      await customerCache.clear();
      setSnackMsg(`Payment of ${formatINR(amountPaise)} deducted from Outstanding Balance.`);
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
      await customerCache.clear();
      setSnackMsg('Entry added to transaction history.');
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
      <AnimatedLoader message="Loading transaction history..." />
    );
  }

  const { customer, summary, entries, recentBills } = ledger;
  const typedPayPaise = rupeesToPaise(payAmount);
  const previewOutstandingPaise = summary.closingBalancePaise - typedPayPaise;

  // Sort bills oldest -> newest (Bill #1, Bill #2, Bill #3...) for clear sequential summary
  const orderedBills = [...recentBills].sort(
    (a, b) => new Date(a.billDate).getTime() - new Date(b.billDate).getTime()
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

      {/* Outstanding Balance Hero */}
      <FadeSlideIn delay={20} offsetY={10}>
        <View style={[styles.heroCard, { backgroundColor: palette.primary, borderColor: palette.gold, borderWidth: 1.2 }]}>
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }}>
          {customer.name} {customer.phone ? `· ${customer.phone}` : ''}
        </Text>
        <Text style={{ color: '#FFFFFF', fontSize: 30, fontWeight: '800', marginVertical: 4 }}>
          {formatINR(summary.closingBalancePaise)}
        </Text>
        <Text style={{ color: palette.goldLight, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 }}>
          TOTAL OUTSTANDING BALANCE
        </Text>

        <View style={styles.heroStats}>
          <View>
            <Text style={styles.heroStatLbl}>Total Billed</Text>
            <Text style={styles.heroStatVal}>{formatINR(summary.totalBilledPaise)}</Text>
          </View>
          <View>
            <Text style={styles.heroStatLbl}>Paid Till Now</Text>
            <Text style={styles.heroStatVal}>{formatINR(summary.totalPaymentsPaise)}</Text>
          </View>
          <View>
            <Text style={styles.heroStatLbl}>Interest / Adj</Text>
            <Text style={styles.heroStatVal}>{formatINR(summary.totalInterestAdjustmentsPaise)}</Text>
          </View>
        </View>
        </View>
      </FadeSlideIn>

      {/* Inline Today's Payment Received Card — reduces directly from Outstanding Balance */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
        <View style={styles.rowBetween}>
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary, marginBottom: 0 }]}>
            Today's Payment Received
          </Text>
          <Button
            mode="text"
            compact
            icon="percent"
            onPress={() => setAdjVisible(true)}
          >
            Interest / Adj
          </Button>
        </View>
        <Text variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 10 }}>
          Any partial or full payment entered here is deducted directly from the Outstanding Balance.
        </Text>

        <View style={styles.rowTwo}>
          <TextInput
            mode="outlined"
            dense
            label="Amount Received (₹) *"
            value={payAmount}
            onChangeText={(v) => setPayAmount(formatIndianNumberInput(v))}
            keyboardType="decimal-pad"
            placeholder="0"
            style={{ width: '53%', marginBottom: 8 }}
          />
          <TextInput
            mode="outlined"
            dense
            label="Date (DD/MM/YYYY)"
            value={payDate}
            onChangeText={(v) => setPayDate(formatDateInputMask(v))}
            placeholder="DD/MM/YYYY"
            keyboardType="number-pad"
            style={{ width: '44%', marginBottom: 8 }}
          />
        </View>

        <SegmentedButtons
          value={payMethod}
          onValueChange={(v) => setPayMethod(v as PaymentMethod)}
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
          label="Payment Note / Reference (Optional)"
          value={payRef}
          onChangeText={setPayRef}
          style={{ marginBottom: 10 }}
        />

        {typedPayPaise > 0 ? (
          <View
            style={[
              styles.previewBox,
              { backgroundColor: palette.successSoft, borderColor: palette.success },
            ]}
          >
            <Text variant="bodySmall" style={{ color: palette.textPrimary }}>
              Outstanding {formatINR(summary.closingBalancePaise)} − Paid {formatINR(typedPayPaise)}
            </Text>
            <Text variant="titleSmall" style={{ color: palette.success, fontWeight: '800', marginTop: 2 }}>
              New Outstanding Balance: {formatINR(previewOutstandingPaise)}
            </Text>
          </View>
        ) : null}

        <Button
          mode="contained"
          icon="cash-minus"
          loading={savingPay}
          disabled={savingPay}
          onPress={() => void handleAddPayment()}
          style={{ borderRadius: 12 }}
        >
          Save Payment & Reduce Balance
        </Button>
      </View>

      {/* Bill-by-Bill Summary */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
        <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
          Bills & Balance Summary ({orderedBills.length})
        </Text>

        {orderedBills.length === 0 ? (
          <Text variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 8 }}>
            No bills recorded yet for this customer.
          </Text>
        ) : (
          orderedBills.map((b) => {
            const billBal = Math.max(0, b.finalTransactionAmountPaise - (b.paidAmountPaise || 0));
            const statusText =
              b.paymentStatus === 'paid'
                ? 'PAID'
                : b.paymentStatus === 'partial'
                ? `PARTIALLY PAID · Bal: ${formatINR(billBal)}`
                : 'UNPAID';
            const statusColor =
              b.paymentStatus === 'paid'
                ? palette.success
                : b.paymentStatus === 'partial'
                ? palette.warning
                : palette.danger;
            return (
              <Pressable
                key={b._id}
                onPress={() => navigation.navigate('BillSummary', { billId: b._id })}
                style={[styles.billRow, { borderBottomColor: palette.cardBorder }]}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                    Bill #{b.billNumber} · {b.vehicleNumber}
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                    {formatDisplayDate(b.billDate)} ·{' '}
                    <Text style={{ color: statusColor, fontWeight: '700' }}>{statusText}</Text>
                  </Text>
                </View>
                <Text style={{ fontWeight: '800', color: palette.primary }}>
                  {formatINR(b.finalTransactionAmountPaise)}
                </Text>
              </Pressable>
            );
          })
        )}

        <Divider style={{ marginVertical: 8 }} />
        {summary.openingBalancePaise !== 0 ? (
          <SummaryKV label="Opening Balance" value={formatINR(summary.openingBalancePaise)} />
        ) : null}
        <SummaryKV label="Total Billed" value={formatINR(summary.totalBilledPaise)} />
        <SummaryKV
          label="Total Paid Till Now"
          value={`−${formatINR(summary.totalPaymentsPaise)}`}
          color={palette.success}
        />
        {summary.totalInterestAdjustmentsPaise !== 0 ? (
          <SummaryKV
            label="Interest / Adjustments"
            value={`+${formatINR(summary.totalInterestAdjustmentsPaise)}`}
            color={palette.warning}
          />
        ) : null}
        <SummaryKV
          label="Total Outstanding Balance"
          value={formatINR(summary.closingBalancePaise)}
          bold
          color={summary.closingBalancePaise > 0 ? palette.danger : palette.success}
        />
      </View>

      {/* Complete Chronological Transaction History */}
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
          No transaction history yet.
        </Text>
      ) : null}

      <Portal>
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

      <Snackbar visible={!!snackMsg} onDismiss={() => setSnackMsg('')} duration={2800}>
        {snackMsg}
      </Snackbar>
    </ScrollView>
  );
};

const SummaryKV: React.FC<{
  label: string;
  value: string;
  bold?: boolean;
  color?: string;
}> = ({ label, value, bold, color }) => {
  const { palette } = useAppTheme();
  return (
    <View style={styles.kvRow}>
      <Text
        variant="bodyMedium"
        style={{
          color: bold ? palette.textPrimary : palette.textSecondary,
          fontWeight: bold ? '800' : '500',
        }}
      >
        {label}
      </Text>
      <Text
        variant="bodyMedium"
        style={{
          color: color || palette.textPrimary,
          fontWeight: bold ? '800' : '700',
        }}
      >
        {value}
      </Text>
    </View>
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
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  rowTwo: { flexDirection: 'row', justifyContent: 'space-between' },
  previewBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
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
