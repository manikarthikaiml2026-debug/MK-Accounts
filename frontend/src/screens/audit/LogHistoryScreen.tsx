import React, { useCallback, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Chip, Searchbar, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { auditApi, type AuditLogEntry, type AuditUserSummary } from '../../api/auditApi';
import { getApiErrorMessage } from '../../api/client';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import { ErrorBanner } from '../../components/ErrorBanner';
import { FadeSlideIn } from '../../components/FadeSlideIn';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import { formatINR } from '../../utils/format';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const ENTITY_FILTERS: { key: string; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'Bill', label: 'Bills' },
  { key: 'Calculation', label: 'Calculations' },
  { key: 'Expense', label: 'Expenses' },
  { key: 'Payment', label: 'Payments' },
  { key: 'Customer', label: 'Customers' },
  { key: 'User', label: 'Logins & Users' },
];

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${dd}/${mm}/${yyyy} · ${hours}:${mins} ${ampm}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SY';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function buildDescription(log: AuditLogEntry): string {
  if (log.reason && log.reason.trim()) {
    return log.reason.trim();
  }
  const snap = log.afterSnapshot ?? log.beforeSnapshot ?? {};
  const billNo = snap.billNumber ? `Bill #${String(snap.billNumber)}` : '';
  const customerName = snap.customerName ? ` (${String(snap.customerName)})` : '';
  const amountPaise =
    typeof snap.amountPaise === 'number'
      ? formatINR(snap.amountPaise)
      : typeof snap.finalTransactionAmountPaise === 'number'
        ? formatINR(snap.finalTransactionAmountPaise)
        : '';

  if (log.entityType === 'User' && log.action === 'login') {
    return 'Signed in to the application';
  }
  if (log.entityType === 'User' && log.action === 'create') {
    const targetName = snap.name ? String(snap.name) : 'new user';
    return `Created user login for ${targetName}`;
  }
  if (log.entityType === 'Bill') {
    if (log.action === 'create') return `Created ${billNo || 'a new bill'}${customerName}`;
    if (log.action === 'update') return `Updated ${billNo || 'bill details'}${customerName}`;
    if (log.action === 'delete') return `Deleted ${billNo || 'bill'}${customerName}`;
    if (log.action === 'finalize') return `Finalized ${billNo || 'bill'}`;
    if (log.action === 'unlock') return `Unlocked ${billNo || 'bill'} for editing`;
  }
  if (log.entityType === 'Calculation') {
    return `Saved weight & rate calculation${billNo ? ` for ${billNo}` : ''}${amountPaise ? ` (${amountPaise})` : ''}`;
  }
  if (log.entityType === 'Expense') {
    return `Updated expenses${billNo ? ` for ${billNo}` : ''}${amountPaise ? ` (${amountPaise})` : ''}`;
  }
  if (log.entityType === 'Payment') {
    return `${log.action === 'delete' ? 'Deleted' : 'Recorded'} payment${amountPaise ? ` of ${amountPaise}` : ''}`;
  }
  if (log.entityType === 'Customer') {
    const cName = snap.name ? String(snap.name) : 'customer';
    return `${log.action === 'create' ? 'Added' : 'Updated'} customer ${cName}`;
  }
  if (log.entityType === 'AccountLedger') {
    return `Adjusted customer account balance`;
  }
  return `${log.action.toUpperCase()} · ${log.entityType}`;
}

export const LogHistoryScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const { palette } = useAppTheme();

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [users, setUsers] = useState<AuditUserSummary[]>([]);
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [userFilter, setUserFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadLogs = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      setError('');
      try {
        const res = await auditApi.list({
          entityType: entityFilter,
          performedBy: userFilter,
          search: search.trim() || undefined,
          limit: 120,
        });
        setLogs(res.logs);
        setUsers(res.users);
      } catch (err) {
        setError(getApiErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [entityFilter, userFilter, search]
  );

  useFocusEffect(
    useCallback(() => {
      void loadLogs();
    }, [loadLogs])
  );

  const getActionMeta = (action: AuditLogEntry['action']) => {
    switch (action) {
      case 'create':
        return { label: 'CREATED', color: palette.success, bg: palette.successSoft, icon: 'plus-circle-outline' as const };
      case 'update':
        return { label: 'UPDATED', color: palette.accent, bg: palette.infoSoft, icon: 'pencil-outline' as const };
      case 'delete':
        return { label: 'DELETED', color: palette.danger, bg: palette.dangerSoft, icon: 'trash-can-outline' as const };
      case 'payment':
        return { label: 'PAYMENT', color: palette.success, bg: palette.successSoft, icon: 'cash-check' as const };
      case 'finalize':
        return { label: 'FINALIZED', color: palette.primary, bg: palette.surfaceVariant, icon: 'lock-check-outline' as const };
      case 'unlock':
        return { label: 'UNLOCKED', color: palette.warning, bg: palette.warningSoft, icon: 'lock-open-outline' as const };
      case 'adjust':
        return { label: 'ADJUSTED', color: palette.warning, bg: palette.warningSoft, icon: 'scale-balance' as const };
      case 'login':
      default:
        return { label: 'LOGIN', color: palette.gold, bg: palette.goldSoft, icon: 'login-variant' as const };
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <View style={[styles.topPanel, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}>
        <Searchbar
          placeholder="Search by staff name, bill #, or action..."
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => void loadLogs()}
          style={[styles.searchbar, { backgroundColor: palette.surfaceVariant }]}
          inputStyle={{ fontSize: 14 }}
        />

        {/* Category Filter */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {ENTITY_FILTERS.map((f) => {
            const active = entityFilter === f.key;
            return (
              <Chip
                key={f.key}
                selected={active}
                onPress={() => setEntityFilter(f.key)}
                style={{
                  backgroundColor: active ? palette.primary : palette.surfaceVariant,
                  marginRight: 6,
                }}
                textStyle={{
                  color: active ? '#FFFFFF' : palette.textPrimary,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                {f.label}
              </Chip>
            );
          })}
        </ScrollView>

        {/* User Filter */}
        {users.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.filterRow, { paddingTop: 4 }]}
          >
            <Chip
              selected={userFilter === 'all'}
              onPress={() => setUserFilter('all')}
              style={{
                backgroundColor: userFilter === 'all' ? palette.accent : palette.surfaceVariant,
                marginRight: 6,
              }}
              textStyle={{
                color: userFilter === 'all' ? '#FFFFFF' : palette.textPrimary,
                fontSize: 11.5,
                fontWeight: '700',
              }}
            >
              All Users
            </Chip>
            {users.map((u) => {
              const active = userFilter === u.id;
              return (
                <Chip
                  key={u.id}
                  selected={active}
                  onPress={() => setUserFilter(u.id)}
                  style={{
                    backgroundColor: active ? palette.accent : palette.surfaceVariant,
                    marginRight: 6,
                  }}
                  textStyle={{
                    color: active ? '#FFFFFF' : palette.textPrimary,
                    fontSize: 11.5,
                    fontWeight: '700',
                  }}
                >
                  {u.name}
                </Chip>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => void loadLogs()} /> : null}

      {loading ? (
        <AnimatedLoader message="Loading activity log history..." />
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadLogs({ silent: true });
              }}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="history" size={44} color={palette.textSecondary} />
              <Text variant="titleMedium" style={{ color: palette.textPrimary, fontWeight: '700', marginTop: 10 }}>
                No activity logs found
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textSecondary, marginTop: 4, textAlign: 'center' }}>
                Changes made by you and your staff will appear here with user name and timestamp.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const meta = getActionMeta(item.action);
            const canOpenBill =
              (item.entityType === 'Bill' || item.entityType === 'Calculation' || item.entityType === 'Expense') &&
              item.action !== 'delete' &&
              Boolean(item.entityId);

            return (
              <FadeSlideIn delay={Math.min(index * 25, 220)} offsetY={10}>
                <View
                  style={[
                    styles.logCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.cardBorder,
                      shadowColor: palette.shadow,
                    },
                  ]}
                >
                  <View style={styles.logHeader}>
                    <View style={[styles.avatar, { backgroundColor: palette.primary }]}>
                      <Text style={[styles.avatarText, { color: palette.goldLight }]}>
                        {getInitials(item.performedByName)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.actorName, { color: palette.textPrimary }]}>
                        {item.performedByName}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: palette.textSecondary, marginTop: 1 }}>
                        {formatDateTime(item.createdAt)}
                      </Text>
                    </View>
                    <View style={[styles.actionBadge, { backgroundColor: meta.bg }]}>
                      <MaterialCommunityIcons name={meta.icon} size={13} color={meta.color} />
                      <Text style={[styles.actionText, { color: meta.color }]}>{meta.label}</Text>
                    </View>
                  </View>

                  <Text style={[styles.description, { color: palette.textPrimary }]}>
                    {buildDescription(item)}
                  </Text>

                  <View style={styles.logFooter}>
                    <Text style={{ fontSize: 11, color: palette.textSecondary, fontWeight: '600' }}>
                      Module: {item.entityType}
                    </Text>
                    {canOpenBill ? (
                      <Pressable
                        onPress={() => navigation.navigate('BillSummary', { billId: item.entityId })}
                        style={styles.viewBillBtn}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: palette.accent }}>
                          View Bill →
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </FadeSlideIn>
            );
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  topPanel: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  searchbar: {
    borderRadius: 14,
    elevation: 0,
    height: 44,
  },
  filterRow: {
    paddingTop: 10,
    paddingBottom: 2,
    alignItems: 'center',
  },
  listContent: {
    padding: 14,
    paddingBottom: 28,
  },
  logCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
    elevation: 1.5,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
  },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  actorName: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  actionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  actionText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  description: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    marginTop: 10,
  },
  logFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.2)',
  },
  viewBillBtn: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
});
