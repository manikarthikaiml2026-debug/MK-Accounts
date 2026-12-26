import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Chip,
  FAB,
  IconButton,
  Searchbar,
  Snackbar,
  Text,
} from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { billsApi } from '../../api/billsApi';
import { getApiErrorMessage } from '../../api/client';
import { ErrorBanner } from '../../components/ErrorBanner';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { BillRecord } from '../../types/api';
import { formatDisplayDate, formatINR } from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'BillHistory'>;

export const BillHistoryScreen: React.FC<Props> = ({ navigation }) => {
  const { palette } = useAppTheme();
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<string>('');
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');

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
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void load(search, paymentFilter, true)} />
        }
      >
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void load(search, paymentFilter)} /> : null}
        {loading && !refreshing ? <ActivityIndicator style={{ marginVertical: 20 }} /> : null}

        {bills.map((b) => (
          <Pressable
            key={b._id}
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
                    {b.paymentStatus.toUpperCase()}
                  </Chip>
                </View>
              </View>

              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.textPrimary }}>
                  {formatINR(b.finalTransactionAmountPaise)}
                </Text>
                <IconButton
                  icon="content-copy"
                  size={18}
                  style={{ margin: 0 }}
                  onPress={() => void handleDuplicate(b._id)}
                />
              </View>
            </View>
          </Pressable>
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

      <Snackbar visible={!!snackMsg} onDismiss={() => setSnackMsg('')} duration={2500}>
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
  chipsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  fab: { position: 'absolute', right: 18, bottom: 22 },
});
