import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Chip,
  Dialog,
  FAB,
  IconButton,
  Portal,
  Searchbar,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { billsApi } from '../../api/billsApi';
import { reportsApi } from '../../api/reportsApi';
import { getApiErrorMessage } from '../../api/client';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorBanner } from '../../components/ErrorBanner';
import { FadeSlideIn } from '../../components/FadeSlideIn';
import { useAuth } from '../../context/AuthContext';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { BillRecord } from '../../types/api';
import { billSessionCache } from '../../utils/billSessionCache';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { customerCache } from '../../utils/storage';

type Props = NativeStackScreenProps<RootStackParamList, 'BillHistory'>;

export const BillHistoryScreen: React.FC<Props> = ({ navigation }) => {
  const { user } = useAuth();
  const { palette } = useAppTheme();
  const isAdmin = user?.role === 'admin';
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<string>('');
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');
  const [resetVisible, setResetVisible] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetting, setResetting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BillRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (q = '', pFilter = '', isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const res = await billsApi.list({
        search: q || undefined,
        paymentStatus: pFilter || undefined,
        limit: 80,
      });
      setBills(res.items);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(search, paymentFilter), 220);
    return () => clearTimeout(t);
  }, [search, paymentFilter, load]);

  const handleDuplicate = async (billId: string) => {
    try {
      const dup = await billsApi.duplicate(billId);
      setSnackMsg(`Duplicated as draft Bill #${dup.bill.billNumber}`);
      navigation.navigate('BillEntry', { billId: dup.bill._id });
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    }
  };

  const handleDeleteBill = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      await billsApi.deleteOrCancel(deleteTarget._id, 'Deleted from Bill History');
      setBills((prev) => prev.filter((b) => b._id !== deleteTarget._id));
      await customerCache.clear();
      setSnackMsg(`Deleted Bill #${deleteTarget.billNumber} and updated customer balance.`);
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleResetAllData = async () => {
    if (resetConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setResetting(true);
    setErrorMsg('');
    try {
      await reportsApi.resetAllData();
      billSessionCache.invalidate();
      await customerCache.clear();
      setBills([]);
      setResetConfirmText('');
      setResetVisible(false);
      setSnackMsg('All test data cleared! Ready to start fresh at Bill #1.');
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  const statusColor = (status: string) => {
    if (status === 'paid') return palette.success;
    if (status === 'partial') return palette.warning;
    return palette.danger;
  };

  return (
    <View style={[styles.flex, { backgroundColor: palette.background }]}>
      <View style={styles.topControls}>
        <Searchbar
          placeholder="Search Bill #, Customer, Vehicle..."
          value={search}
          onChangeText={setSearch}
          style={{ backgroundColor: palette.surface, marginBottom: 8 }}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {[
            { key: '', label: 'All' },
            { key: 'unpaid', label: 'Unpaid' },
            { key: 'partial', label: 'Partial' },
            { key: 'paid', label: 'Paid' },
          ].map((f) => (
            <Chip
              key={f.key || 'all'}
              selected={paymentFilter === f.key}
              onPress={() => setPaymentFilter(f.key)}
              style={{
                marginRight: 8,
                backgroundColor: paymentFilter === f.key ? palette.primary : palette.surface,
              }}
              textStyle={{ color: paymentFilter === f.key ? '#FFF' : palette.textPrimary }}
            >
              {f.label}
            </Chip>
          ))}
          {isAdmin && bills.length > 0 ? (
            <Chip
              icon="delete-sweep-outline"
              onPress={() => {
                setResetConfirmText('');
                setResetVisible(true);
              }}
              style={{ backgroundColor: palette.dangerSoft, borderColor: palette.danger, borderWidth: 1 }}
              textStyle={{ color: palette.danger, fontWeight: '700' }}
            >
              Clear All Test Data
            </Chip>
          ) : null}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void load(search, paymentFilter, true)} />
        }
      >
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void load(search, paymentFilter)} /> : null}
        {loading && !refreshing ? <AnimatedLoader message="Loading bills..." /> : null}

        {bills.map((b, idx) => (
          <FadeSlideIn key={b._id} delay={idx < 8 ? idx * 35 : 0} offsetY={10}>
            <Pressable
              onPress={() => navigation.navigate('BillSummary', { billId: b._id })}
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.cardBorder },
              ]}
            >
            <View style={styles.rowBetween}>
              <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.primary }}>
                Bill #{b.billNumber} {b.isLocked ? '🔒' : ''}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                {formatDisplayDate(b.billDate)}
              </Text>
            </View>

            <Text variant="bodyMedium" style={{ fontWeight: '600', color: palette.textPrimary, marginTop: 2 }}>
              {b.customerNameSnapshot} · {b.vehicleNumber}
            </Text>

            <View style={[styles.rowBetween, { marginTop: 8 }]}>
              <View>
                <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                  Gross: {b.totalGrossWeight.toFixed(1)} kg · Net: {b.totalNetWeight.toFixed(1)} kg
                </Text>
                <View style={styles.chipsRow}>
                  <Chip compact style={{ marginRight: 6, backgroundColor: palette.surfaceVariant }}>
                    {b.status.replace('_', ' ').toUpperCase()}
                  </Chip>
                  <Chip compact textStyle={{ color: statusColor(b.paymentStatus), fontWeight: '700' }}>
                    {b.paymentStatus === 'partial'
                      ? `PARTIALLY PAID · Bal: ${formatINR(
                          Math.max(0, b.finalTransactionAmountPaise - (b.paidAmountPaise || 0))
                        )}`
                      : b.paymentStatus.toUpperCase()}
                  </Chip>
                </View>
              </View>

              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.textPrimary }}>
                  {formatINR(b.finalTransactionAmountPaise)}
                </Text>
                <View style={styles.rowActions}>
                  <IconButton
                    icon="content-copy"
                    size={18}
                    style={{ margin: 0 }}
                    onPress={() => void handleDuplicate(b._id)}
                  />
                  {isAdmin ? (
                    <IconButton
                      icon="delete-outline"
                      iconColor={palette.danger}
                      size={19}
                      style={{ margin: 0 }}
                      onPress={() => setDeleteTarget(b)}
                    />
                  ) : null}
                </View>
              </View>
            </View>
            </Pressable>
          </FadeSlideIn>
        ))}

        {!loading && bills.length === 0 ? (
          <Text style={{ textAlign: 'center', color: palette.textSecondary, marginTop: 36 }}>
            No bills match your search yet.
          </Text>
        ) : null}
      </ScrollView>

      <FAB
        icon="plus"
        style={[styles.fab, { backgroundColor: palette.primary }]}
        color="#FFFFFF"
        onPress={() => navigation.navigate('BillEntry', {})}
      />

      <Portal>
        <Dialog visible={resetVisible} onDismiss={() => setResetVisible(false)}>
          <Dialog.Title>Delete All Previous Data?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={{ marginBottom: 10 }}>
              This permanently deletes all test bills, customers, expenses, payments, and ledger
              records, and resets bill numbering to #1.
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 12 }}>
              Your owner login and APARNA SEA FOODS settings will stay safe.
            </Text>
            <TextInput
              mode="outlined"
              label="Type DELETE to confirm"
              value={resetConfirmText}
              onChangeText={setResetConfirmText}
              autoCapitalize="characters"
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setResetVisible(false)}>Cancel</Button>
            <Button
              mode="contained"
              buttonColor={palette.danger}
              loading={resetting}
              disabled={resetting || resetConfirmText.trim().toUpperCase() !== 'DELETE'}
              onPress={() => void handleResetAllData()}
            >
              Delete All
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <ConfirmDialog
        visible={!!deleteTarget}
        title={`Delete Bill #${deleteTarget?.billNumber ?? ''}?`}
        message={
          deleteTarget
            ? `This will permanently delete Bill #${deleteTarget.billNumber} (${deleteTarget.customerNameSnapshot}) and update the customer's outstanding balance.`
            : ''
        }
        confirmLabel={deleting ? 'Deleting...' : 'Delete Bill'}
        destructive
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void handleDeleteBill()}
      />

      <Snackbar visible={!!snackMsg} onDismiss={() => setSnackMsg('')} duration={2800}>
        {snackMsg}
      </Snackbar>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topControls: { padding: 14, paddingBottom: 6 },
  content: { padding: 12, paddingTop: 6, paddingBottom: 92, maxWidth: 680, width: '100%', alignSelf: 'center' },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowActions: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  chipsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  fab: { position: 'absolute', right: 18, bottom: 22 },
});
