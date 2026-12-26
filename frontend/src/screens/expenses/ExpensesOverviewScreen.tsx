import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Chip, Text } from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { reportsApi, type ExpenseReportResponse } from '../../api/reportsApi';
import { getApiErrorMessage } from '../../api/client';
import { DateFilterBar } from '../../components/DateFilterBar';
import { ErrorBanner } from '../../components/ErrorBanner';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { DateRangePreset } from '../../types/api';
import { formatDisplayDate, formatINR } from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'ExpensesOverview'>;

export const ExpensesOverviewScreen: React.FC<Props> = ({ navigation }) => {
  const { palette } = useAppTheme();
  const [preset, setPreset] = useState<DateRangePreset>('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<ExpenseReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const res = await reportsApi.getExpenses({
        range: preset,
        ...(preset === 'custom' && customFrom && customTo ? { from: customFrom, to: customTo } : {}),
      });
      setData(res);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [preset, customFrom, customTo]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxCat = Math.max(1, ...(data?.byCategory.map((c) => c.totalAmountPaise) ?? [1]));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <DateFilterBar
        selectedPreset={preset}
        customFrom={customFrom}
        customTo={customTo}
        onSelectPreset={setPreset}
        onApplyCustom={(f, t) => {
          setCustomFrom(f);
          setCustomTo(t);
          setPreset('custom');
        }}
      />

      {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void load()} /> : null}
      {loading && !refreshing ? <ActivityIndicator style={{ marginVertical: 20 }} /> : null}

      {data ? (
        <>
          <View style={[styles.hero, { backgroundColor: palette.primary }]}>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>
              Total Expenses ({data.range.label})
            </Text>
            <Text style={{ color: '#FFFFFF', fontSize: 28, fontWeight: '800', marginTop: 2 }}>
              {formatINR(data.grandTotalPaise)}
            </Text>
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
            <Text variant="titleSmall" style={[styles.sectionTitle, { color: palette.primary }]}>
              Category Breakdown
            </Text>
            {data.byCategory.map((c) => {
              const pct = Math.round((c.totalAmountPaise / maxCat) * 100);
              return (
                <View key={c.category} style={{ marginBottom: 12 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontWeight: '600', color: palette.textPrimary }}>
                      {c.category.replace('_', ' ').toUpperCase()} ({c.count})
                    </Text>
                    <Text style={{ fontWeight: '700', color: palette.primary }}>
                      {formatINR(c.totalAmountPaise)}
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: palette.surfaceVariant }]}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${Math.max(4, pct)}%`, backgroundColor: palette.primary },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
            {data.byCategory.length === 0 ? (
              <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                No expenses recorded for this period.
              </Text>
            ) : null}
          </View>

          <Text variant="titleMedium" style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            Recent Bill Expenses
          </Text>
          {data.expenses
            .filter((e) => e.amountPaise > 0)
            .map((e, idx) => {
              const billObj = typeof e.billId === 'object' && e.billId ? e.billId : null;
              return (
                <Pressable
                  key={e._id || idx}
                  disabled={!billObj}
                  onPress={() => billObj && navigation.navigate('BillExpenses', { billId: billObj._id })}
                  style={[
                    styles.itemCard,
                    { backgroundColor: palette.surface, borderColor: palette.cardBorder },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text variant="titleSmall" style={{ fontWeight: '700', color: palette.textPrimary }}>
                      {e.name}
                    </Text>
                    <Text variant="bodySmall" style={{ color: palette.textSecondary }}>
                      {billObj
                        ? `Bill #${billObj.billNumber} · ${billObj.customerNameSnapshot} · ${formatDisplayDate(billObj.billDate)}`
                        : 'Expense'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontWeight: '800', color: palette.warning }}>
                      {formatINR(e.amountPaise)}
                    </Text>
                    <Chip compact style={{ marginTop: 2, backgroundColor: palette.warningSoft }}>
                      {e.category.replace('_', ' ')}
                    </Chip>
                  </View>
                </Pressable>
              );
            })}
        </>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 36, maxWidth: 680, width: '100%', alignSelf: 'center' },
  hero: { borderRadius: 18, padding: 18, marginVertical: 10 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, marginBottom: 14 },
  sectionTitle: { fontWeight: '700', marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  barTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
});
