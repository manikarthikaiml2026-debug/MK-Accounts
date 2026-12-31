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
import { MaterialCommunityIcons } from '@expo/vector-icons';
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
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteVisible, setBulkDeleteVisible] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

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

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setBulkDeleting(true);
    setErrorMsg('');
    try {
      for (const id of selectedIds) {
        await billsApi.deleteOrCancel(id, 'Bulk deleted from Bill History');
      }
      const deletedCount = selectedIds.length;
      setBills((prev) => prev.filter((b) => !selectedIds.includes(b._id)));
      setSelectedIds([]);
      setSelectMode(false);
      setBulkDeleteVisible(false);
      await customerCache.clear();
      setSnackMsg(`Deleted ${deletedCount} bill(s) and updated customer balances.`);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setBulkDeleting(false);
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
          {bills.length > 0 ? (
            <Chip
              icon={selectMode ? 'close' : 'checkbox-multiple-marked-outline'}
              onPress={() => {
                setSelectMode((prev) => !prev);
                setSelectedIds([]);
              }}
              style={{
                marginRight: 8,
                backgroundColor: selectMode ? palette.primary : palette.surfaceVariant,
              }}
              textStyle={{ color: selectMode ? '#FFF' : palette.textPrimary, fontWeight: '700' }}
            >
              {selectMode ? 'Cancel Select' : 'Select'}
            </Chip>
          ) : null}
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

        {selectMode ? (
          <View style={[styles.bulkBar, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
            <Text style={{ fontWeight: '700', color: palette.textPrimary, fontSize: 13 }}>
              {selectedIds.length} selected
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                compact
                mode="text"
                onPress={() =>
                  setSelectedIds(
                    selectedIds.length === bills.length ? [] : bills.map((b) => b._id)
                  )
                }
              >
                {selectedIds.length === bills.length ? 'Unselect All' : 'Select All'}
              </Button>
              <Button
                compact
                mode="contained"
                buttonColor={palette.danger}
                disabled={selectedIds.length === 0}
                onPress={() => setBulkDeleteVisible(true)}
              >
                Delete ({selectedIds.length})
              </Button>
            </View>
          </View>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void load(search, paymentFilter, true)} />
        }
      >
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void load(search, paymentFilter)} /> : null}
        {loading && !refreshing ? <AnimatedLoader message="Loading bills..." /> : null}

        {bills.map((b, idx) => {
          const isSelected = selectedIds.includes(b._id);
          return (
          <FadeSlideIn key={b._id} delay={idx < 8 ? idx * 35 : 0} offsetY={10}>
            <Pressable
              onPress={() =>
                selectMode
                  ? toggleSelect(b._id)
                  : navigation.navigate('BillSummary', { billId: b._id })
              }
              style={[
                styles.card,
                {
                  backgroundColor: palette.surface,
                  borderColor: isSelected ? palette.primary : palette.cardBorder,
                  borderWidth: isSelected ? 1.8 : 1,
                },
              ]}
            >
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 8 }}>
                {selectMode ? (
                  <MaterialCommunityIcons
                    name={isSelected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                    size={21}
                    color={isSelected ? palette.primary : palette.textSecondary}
                    style={{ marginRight: 8 }}
                  />
                ) : null}
                <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.primary }}>
                  Bill #{b.billNumber} {b.isLocked ? '🔒' : ''}
                </Text>
              </View>
              <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.textPrimary }}>
                {formatINR(b.finalTransactionAmountPaise)}
              </Text>
            </View>

            <View style={[styles.rowBetween, { marginTop: 2 }]}>
              <Text
                variant="bodyMedium"
                numberOfLines={1}
                style={{ fontWeight: '600', color: palette.textPrimary, flex: 1, paddingRight: 8 }}
              >
                {b.customerNameSnapshot} · {b.vehicleNumber}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                {formatDisplayDate(b.billDate)}
              </Text>
            </View>

            <View style={[styles.rowBetween, { marginTop: 8, alignItems: 'flex-end' }]}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                  Gross: {b.totalGrossWeight.toFixed(1)} kg · Net: {b.totalNetWeight.toFixed(1)} kg
                </Text>
                <View style={styles.chipsRow}>
                  <Chip compact style={{ backgroundColor: palette.surfaceVariant }}>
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

              {!selectMode ? (
                <View style={styles.rowActions}>
                  <IconButton
                    icon="content-copy"
                    size={18}
                    style={{ margin: 0 }}
                    onPress={() => void handleDuplicate(b._id)}
                  />
                  <IconButton
                    icon="delete-outline"
                    iconColor={palette.danger}
                    size={19}
                    style={{ margin: 0 }}
                    onPress={() => setDeleteTarget(b)}
                  />
                </View>
              ) : null}
            </View>
            </Pressable>
          </FadeSlideIn>
          );
        })}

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
        requireConfirmationText="DELETE"
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void handleDeleteBill()}
      />

      <ConfirmDialog
        visible={bulkDeleteVisible}
        title={`Delete ${selectedIds.length} Selected Bill(s)?`}
        message="This will permanently delete the selected bills and recalculate the affected customers' balances."
        confirmLabel={bulkDeleting ? 'Deleting...' : `Delete ${selectedIds.length} Bills`}
        destructive
        requireConfirmationText="DELETE"
        onCancel={() => !bulkDeleting && setBulkDeleteVisible(false)}
        onConfirm={() => void handleBulkDelete()}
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
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  fab: { position: 'absolute', right: 18, bottom: 22 },
});
