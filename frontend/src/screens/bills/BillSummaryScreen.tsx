import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import {
  ActivityIndicator,
  Button,
  Chip,
  Divider,
  Snackbar,
  Text,
} from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { billsApi } from '../../api/billsApi';
import { getApiErrorMessage } from '../../api/client';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import { BillStepper } from '../../components/BillStepper';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorBanner } from '../../components/ErrorBanner';
import { TransactionShareCard } from '../../components/TransactionShareCard';
import { TupleShareCard, type TupleShareData } from '../../components/TupleShareCard';
import { useAuth } from '../../context/AuthContext';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { FullTransactionPayload } from '../../types/api';
import { billSessionCache } from '../../utils/billSessionCache';
import { formatDisplayDate, formatINR } from '../../utils/format';
import {
  generateTransactionPdf,
  preloadPdfLogo,
  shareScreenshotOnWhatsApp,
  shareTransactionPdf,
  shareTupleOnWhatsApp,
} from '../../utils/pdfTemplate';
import { customerCache } from '../../utils/storage';

type Props = NativeStackScreenProps<RootStackParamList, 'BillSummary'>;

export const BillSummaryScreen: React.FC<Props> = ({ route, navigation }) => {
  const { billId } = route.params;
  const { user } = useAuth();
  const { palette } = useAppTheme();
  const isAdmin = user?.role === 'admin';

  const [data, setData] = useState<FullTransactionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');
  const [deleteDialogVisible, setDeleteDialogVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const shareCardRef = useRef<View | null>(null);
  const tupleCardRef = useRef<View | null>(null);

  const load = useCallback(async () => {
    const cached = billSessionCache.get(billId);
    if (cached) {
      setData(cached);
      setLoading(false);
      return; // Instant 0ms render!
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const full = await billsApi.getById(billId);
      setData(full);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [billId]);

  useEffect(() => {
    preloadPdfLogo();
    void load();
  }, [load]);

  // Android hardware Back button always returns to Step 3 (Expenses)
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      navigation.navigate('BillExpenses', { billId });
      return true;
    });
    return () => sub.remove();
  }, [billId, navigation]);

  const handleFinalize = async (lock = false) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const updated = await billsApi.finalize(billId, lock);
      setData(updated);
      setSnackMsg(
        lock
          ? 'Transaction saved, posted to ledger & locked!'
          : 'Transaction saved & posted to customer ledger!'
      );
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleLock = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const updated = await billsApi.toggleLock(billId, !data.bill.isLocked);
      setData(updated);
      setSnackMsg(updated.bill.isLocked ? 'Transaction locked.' : 'Transaction unlocked for editing.');
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async () => {
    setBusy(true);
    try {
      const dup = await billsApi.duplicate(billId);
      setSnackMsg(`Created draft Bill #${dup.bill.billNumber}`);
      navigation.replace('BillEntry', { billId: dup.bill._id });
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBill = async () => {
    setDeleting(true);
    setErrorMsg('');
    try {
      await billsApi.deleteOrCancel(billId, 'Deleted from Bill Summary');
      await customerCache.clear();
      setDeleteDialogVisible(false);
      navigation.navigate('BillHistory');
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handlePdfAction = async (action: 'download' | 'share' | 'whatsapp' | 'tuple') => {
    if (!data) return;
    setBusy(true);
    setErrorMsg('');
    try {
      if (action === 'download') {
        await generateTransactionPdf(data);
        setSnackMsg(`Bill #${data.bill.billNumber} PDF downloaded!`);
      } else if (action === 'share') {
        const result = await shareTransactionPdf(data);
        if (result === 'downloaded') {
          setSnackMsg(`Bill #${data.bill.billNumber} PDF downloaded! Attach it in WhatsApp to send.`);
        }
      } else if (action === 'tuple') {
        const tuplePayload: TupleShareData = {
          businessName: data.business.businessName,
          gstin: data.business.gstin,
          contactPhone: data.business.contactPhone,
          billNumber: data.bill.billNumber,
          billDate: data.bill.billDate,
          customerName: data.bill.customerNameSnapshot,
          vehicleNumber: data.bill.vehicleNumber,
          driverName: data.bill.driverName,
          driverMobile: data.bill.driverMobile,
          remarks: data.bill.remarks,
          items: data.items,
          totalBoxes: data.bill.totalBoxes,
          totalGrossWeight: data.bill.totalGrossWeight,
        };
        if (Platform.OS !== 'web') {
          if (!tupleCardRef.current) {
            throw new Error('Tuple card is still loading. Please try again.');
          }
          const tmpUri = await captureRef(tupleCardRef, {
            format: 'png',
            quality: 1,
            result: 'tmpfile',
            width: 1260,
          });
          const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
          const destUri = `${FileSystem.cacheDirectory}AparnaSeaFoods_Tuple_${safeNum}.png`;
          try {
            await FileSystem.deleteAsync(destUri, { idempotent: true });
            await FileSystem.copyAsync({ from: tmpUri, to: destUri });
          } catch {
            // Fall back to tmpUri
          }
          const shareUri = (await FileSystem.getInfoAsync(destUri)).exists ? destUri : tmpUri;
          const canShare = await Sharing.isAvailableAsync();
          if (!canShare) {
            throw new Error('Sharing is not available on this device.');
          }
          await Sharing.shareAsync(shareUri, {
            mimeType: 'image/png',
            dialogTitle: `Share Tuple #${data.bill.billNumber} on WhatsApp`,
            UTI: 'public.png',
          });
        } else {
          const result = await shareTupleOnWhatsApp(tuplePayload);
          if (result === 'downloaded') {
            setSnackMsg('Tuple card downloaded! Attach it in WhatsApp to send.');
          }
        }
      } else {
        if (Platform.OS !== 'web') {
          if (!shareCardRef.current) {
            throw new Error('Card preview is still loading. Please try again.');
          }
          // Capture crisp 3.4x high-clarity PNG card
          const tmpUri = await captureRef(shareCardRef, {
            format: 'png',
            quality: 1,
            result: 'tmpfile',
            width: 1440,
          });
          const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
          const destUri = `${FileSystem.cacheDirectory}AparnaSeaFoods_Card_${safeNum}.png`;
          try {
            await FileSystem.deleteAsync(destUri, { idempotent: true });
            await FileSystem.copyAsync({ from: tmpUri, to: destUri });
          } catch {
            // Fall back to tmpUri if copy fails
          }
          const shareUri = (await FileSystem.getInfoAsync(destUri)).exists ? destUri : tmpUri;
          const canShare = await Sharing.isAvailableAsync();
          if (!canShare) {
            throw new Error('Sharing is not available on this device.');
          }
          await Sharing.shareAsync(shareUri, {
            mimeType: 'image/png',
            dialogTitle: `Share Bill #${data.bill.billNumber} Card on WhatsApp`,
            UTI: 'public.png',
          });
        } else {
          const result = await shareScreenshotOnWhatsApp(data);
          if (result === 'downloaded') {
            setSnackMsg('Screenshot downloaded! Attach it in WhatsApp to send.');
          }
        }
      }
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) {
    return errorMsg ? (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ErrorBanner message={errorMsg} onRetry={() => void load()} />
      </View>
    ) : (
      <AnimatedLoader message="Loading bill summary..." />
    );
  }

  const { bill, items, calculation, expenses, accountSummary, business, auditLogs } = data;

  return (
    <View style={[styles.flex, { backgroundColor: palette.background }]}>
      <BillStepper
        current={4}
        onStepPress={(step) => {
          if (step === 1) navigation.navigate('BillEntry', { billId });
          if (step === 2) navigation.navigate('BillCalculation', { billId });
          if (step === 3) navigation.navigate('BillExpenses', { billId });
        }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

        {/* Royal Status Header */}
        <View
          style={[
            styles.banner,
            { backgroundColor: palette.primaryDark, borderColor: palette.gold, borderWidth: 1.5 },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={{ color: palette.goldLight, fontSize: 11.5, fontWeight: '800', letterSpacing: 1 }}>
                {business.businessName.toUpperCase()}
              </Text>
              <Text variant="headlineSmall" style={{ color: '#FFFFFF', fontWeight: '800', marginTop: 2 }}>
                Bill #{bill.billNumber}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Chip
                compact
                style={{ backgroundColor: 'rgba(197, 155, 59, 0.22)' }}
                textStyle={{ color: palette.goldLight, fontWeight: '800', fontSize: 10.5 }}
              >
                {bill.status.replace('_', ' ').toUpperCase()}
              </Chip>
              {bill.isLocked ? (
                <Text style={{ color: palette.goldLight, fontSize: 11, fontWeight: '700', marginTop: 4 }}>
                  LOCKED
                </Text>
              ) : null}
            </View>
          </View>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{ color: palette.goldLight, fontSize: 27, fontWeight: '800', marginTop: 10 }}
          >
            {formatINR(bill.finalTransactionAmountPaise)}
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.82)', fontSize: 12.5, marginTop: 2 }}>
            {formatDisplayDate(bill.billDate)} · {bill.customerNameSnapshot} · {bill.vehicleNumber}
          </Text>
        </View>

        {/* Edit Navigation Chips */}
        <View style={styles.editRow}>
          <Button
            mode="outlined"
            compact
            disabled={bill.isLocked}
            onPress={() => navigation.navigate('BillEntry', { billId })}
          >
            Edit Bill
          </Button>
          <Button
            mode="outlined"
            compact
            disabled={bill.isLocked}
            onPress={() => navigation.navigate('BillCalculation', { billId })}
          >
            Edit Calc
          </Button>
          <Button
            mode="outlined"
            compact
            disabled={bill.isLocked}
            onPress={() => navigation.navigate('BillExpenses', { billId })}
          >
            Edit Exp
          </Button>
        </View>

        {/* A. Bill Details */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
            A. Bill Details
          </Text>
          <KV label="Customer (To)" value={bill.customerNameSnapshot} />
          <KV label="Vehicle Number" value={bill.vehicleNumber} />
          <KV label="Driver Name" value={bill.driverName || '-'} />
          <KV label="Driver Mobile" value={bill.driverMobile || '-'} />
        </View>

        {/* B. Particulars */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
            B. Particulars ({bill.totalBoxes} boxes · {bill.totalGrossWeight.toFixed(1)} kg)
          </Text>
          {items.map((it) => (
            <View key={it._id || it.serialNumber} style={[styles.lineRow, { borderBottomColor: palette.cardBorder }]}>
              <Text style={{ flex: 1, color: palette.textPrimary }}>
                {it.serialNumber}. {it.particulars} {it.count ? `(${it.count})` : ''}
              </Text>
              <Text style={{ color: palette.textSecondary, marginRight: 10 }}>
                {it.boxes} bx
              </Text>
              <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                {it.totalWeight.toFixed(1)} kg
              </Text>
            </View>
          ))}
        </View>

        {/* C. Weight & Amount Calculation */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
            C. Weight & Amount Calculation
          </Text>
          {(calculation?.rows ?? []).map((r, i) => (
            <View key={r._id || i} style={[styles.lineRow, { borderBottomColor: palette.cardBorder }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '600', color: palette.textPrimary }}>
                  {r.particulars} {r.isNetWeightAdjusted ? '• Adjusted' : ''}
                </Text>
                <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                  {r.grossWeight.toFixed(1)} − {r.deductionPercent}% = {r.netWeight.toFixed(1)} kg ×{' '}
                  {formatINR(r.ratePaise)}
                </Text>
              </View>
              <Text style={{ fontWeight: '700', color: palette.primary }}>
                {formatINR(r.amountPaise)}
              </Text>
            </View>
          ))}
          {!calculation ? (
            <Text variant="bodySmall" style={{ color: palette.danger }}>
              Calculation not saved yet. Tap "Edit Calc".
            </Text>
          ) : null}
        </View>

        {/* D. Expenses */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
            D. Expenses ({bill.expenseTreatment})
          </Text>
          {expenses
            .filter((e) => e.amountPaise > 0)
            .map((e, i) => (
              <View key={e._id || i} style={[styles.lineRow, { borderBottomColor: palette.cardBorder }]}>
                <Text style={{ flex: 1, color: palette.textPrimary }}>
                  {e.name}
                  {e.quantity && e.ratePaise ? ` (${e.quantity} × ${formatINR(e.ratePaise)})` : ''}
                </Text>
                <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                  {formatINR(e.amountPaise)}
                </Text>
              </View>
            ))}
          <KV label="Total Expenses" value={formatINR(bill.totalExpensesPaise)} bold />
        </View>

        {/* E. Financial & Account Summary */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
          <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
            E. Bill Total & Account Balance
          </Text>
          <KV label="Product Amount" value={formatINR(bill.productAmountPaise)} />
          <KV
            label={
              bill.expenseTreatment === 'deduct'
                ? 'Less: Total Expenses'
                : bill.expenseTreatment === 'add'
                ? 'Add: Total Expenses'
                : 'Expenses (Separate)'
            }
            value={
              bill.expenseTreatment === 'deduct'
                ? `−${formatINR(bill.totalExpensesPaise)}`
                : bill.expenseTreatment === 'add'
                ? `+${formatINR(bill.totalExpensesPaise)}`
                : formatINR(bill.totalExpensesPaise)
            }
            color={bill.expenseTreatment === 'deduct' ? palette.warning : palette.textPrimary}
          />
          {(bill.farmerCuttingPaise || 0) > 0 ? (
            <>
              <KV
                label="Subtotal (Before Cutting)"
                value={formatINR(
                  bill.finalTransactionAmountPaise + (bill.farmerCuttingPaise || 0)
                )}
              />
              <KV
                label="Less: Farmer Cutting"
                value={`−${formatINR(bill.farmerCuttingPaise || 0)}`}
                color={palette.warning}
              />
            </>
          ) : null}
          <KV
            label="Today's Total Amount"
            value={formatINR(accountSummary.billAmountPaise || bill.finalTransactionAmountPaise)}
            bold
          />
          <Divider style={{ marginVertical: 8 }} />
          <KV label="Previous Balance (O.B)" value={formatINR(accountSummary.openingBalancePaise)} />
          <KV
            label="Total Balance"
            value={formatINR(
              accountSummary.openingBalancePaise +
                (accountSummary.billAmountPaise || bill.finalTransactionAmountPaise)
            )}
            bold
          />
          <KV
            label="Amount Received Today"
            value={formatINR(accountSummary.paymentsReceivedPaise)}
            color={palette.success}
          />
          <KV
            label="Remaining Balance"
            value={formatINR(
              accountSummary.openingBalancePaise +
                (accountSummary.billAmountPaise || bill.finalTransactionAmountPaise) -
                accountSummary.paymentsReceivedPaise
            )}
            bold
            color={palette.primary}
          />
          <KV
            label="Additional Interest / Adj"
            value={formatINR(accountSummary.interestAndAdjustmentsPaise)}
            color={palette.warning}
          />
          <KV
            label="Final Balance (Next Bill O.B)"
            value={formatINR(accountSummary.closingBalancePaise)}
            bold
            color={palette.danger}
          />
        </View>

        {/* Bottom Action Buttons */}
        <View style={styles.btnStack}>
          <Button
            mode="contained"
            icon="check-decagram"
            loading={busy}
            disabled={busy}
            onPress={() => void handleFinalize(false)}
            style={styles.fullBtn}
            contentStyle={{ paddingVertical: 5 }}
          >
            {bill.status === 'finalized'
              ? 'Update Transaction in Ledger'
              : 'Save Transaction to Transaction Ledger'}
          </Button>

          <Button
            mode="contained"
            icon="share-variant"
            buttonColor="#0D7C52"
            textColor="#FFFFFF"
            disabled={busy}
            onPress={() => void handlePdfAction('whatsapp')}
            style={[styles.fullBtn, { marginTop: 10 }]}
            contentStyle={{ paddingVertical: 5 }}
          >
            Share Details
          </Button>

          <Button
            mode="outlined"
            icon="table-large"
            disabled={busy}
            onPress={() => void handlePdfAction('tuple')}
            style={[styles.fullBtn, { marginTop: 10 }]}
          >
            Share Tuple Only (Particulars)
          </Button>

          <View style={[styles.rowBetween, { marginTop: 10 }]}>
            <Button
              mode="contained-tonal"
              icon="file-pdf-box"
              disabled={busy}
              onPress={() => void handlePdfAction('share')}
              style={{ width: '48.5%', borderRadius: 12 }}
            >
              Share PDF
            </Button>
            <Button
              mode="outlined"
              icon="download"
              disabled={busy}
              onPress={() => void handlePdfAction('download')}
              style={{ width: '48.5%', borderRadius: 12 }}
            >
              Download PDF
            </Button>
          </View>

          <View style={[styles.rowBetween, { marginTop: 8 }]}>
            <Button
              mode="text"
              icon="content-copy"
              disabled={busy}
              onPress={() => void handleDuplicate()}
            >
              Duplicate Bill
            </Button>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {isAdmin ? (
                <Button
                  mode="text"
                  icon={bill.isLocked ? 'lock-open-outline' : 'lock-outline'}
                  disabled={busy}
                  onPress={() => void handleToggleLock()}
                >
                  {bill.isLocked ? 'Unlock' : 'Lock'}
                </Button>
              ) : null}
              <Button
                mode="text"
                icon="delete-outline"
                textColor={palette.danger}
                disabled={busy}
                onPress={() => setDeleteDialogVisible(true)}
              >
                Delete
              </Button>
            </View>
          </View>
        </View>

        {/* Audit History */}
        {auditLogs.length > 0 ? (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder, marginTop: 12 }]}>
            <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
              Audit History
            </Text>
            {auditLogs.slice(0, 8).map((log) => (
              <Text key={log._id} variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 4 }}>
                • {formatDisplayDate(log.createdAt)} — {log.entityType} {log.action.toUpperCase()} by{' '}
                {log.performedByName || 'User'}
                {log.reason ? ` (${log.reason})` : ''}
              </Text>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={deleteDialogVisible}
        title={`Delete Bill #${bill.billNumber}?`}
        message={`This will permanently delete Bill #${bill.billNumber} (${bill.customerNameSnapshot}) and update the customer's outstanding balance.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete Bill'}
        destructive
        requireConfirmationText="DELETE"
        onCancel={() => !deleting && setDeleteDialogVisible(false)}
        onConfirm={() => void handleDeleteBill()}
      />

      <Snackbar visible={!!snackMsg} onDismiss={() => setSnackMsg('')} duration={2800}>
        {snackMsg}
      </Snackbar>

      {/* Off-screen visual cards for high-res PNG capture on native Android/iOS */}
      {Platform.OS !== 'web' ? (
        <View style={styles.offscreenCardWrap} pointerEvents="none">
          <TransactionShareCard ref={shareCardRef} data={data} />
          <TupleShareCard
            ref={tupleCardRef}
            data={{
              businessName: business.businessName,
              gstin: business.gstin,
              contactPhone: business.contactPhone,
              billNumber: bill.billNumber,
              billDate: bill.billDate,
              customerName: bill.customerNameSnapshot,
              vehicleNumber: bill.vehicleNumber,
              driverName: bill.driverName,
              driverMobile: bill.driverMobile,
              remarks: bill.remarks,
              items,
              totalBoxes: bill.totalBoxes,
              totalGrossWeight: bill.totalGrossWeight,
            }}
          />
        </View>
      ) : null}
    </View>
  );
};

const KV: React.FC<{ label: string; value: string; bold?: boolean; color?: string }> = ({
  label,
  value,
  bold,
  color,
}) => {
  const { palette } = useAppTheme();
  return (
    <View style={styles.kvRow}>
      <Text
        variant="bodyMedium"
        numberOfLines={2}
        style={{ color: palette.textSecondary, flex: 1, paddingRight: 10 }}
      >
        {label}
      </Text>
      <Text
        variant="bodyMedium"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          color: color || palette.textPrimary,
          fontWeight: bold ? '800' : '600',
          flexShrink: 0,
        }}
      >
        {value}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  content: { padding: 14, paddingBottom: 40, maxWidth: 680, width: '100%', alignSelf: 'center' },
  banner: { borderRadius: 18, padding: 16, marginBottom: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  sectionTitle: { fontWeight: '700', marginBottom: 8 },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  btnStack: { marginTop: 4 },
  fullBtn: { borderRadius: 12 },
  offscreenCardWrap: {
    position: 'absolute',
    left: -10000,
    top: 0,
    opacity: 1,
  },
});
