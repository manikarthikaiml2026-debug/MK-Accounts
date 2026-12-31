import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Dialog,
  FAB,
  Portal,
  Searchbar,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { customersApi } from '../../api/customersApi';
import { getApiErrorMessage } from '../../api/client';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import { ErrorBanner } from '../../components/ErrorBanner';
import { FadeSlideIn } from '../../components/FadeSlideIn';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { CustomerRecord } from '../../types/api';
import { rupeesToPaise } from '../../utils/calculation';
import { formatIndianNumberInput, formatINR } from '../../utils/format';
import { customerCache } from '../../utils/storage';

type Props = NativeStackScreenProps<RootStackParamList, 'Customers'>;

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'C'
  );
}

export const CustomersScreen: React.FC<Props> = ({ navigation }) => {
  const { palette } = useAppTheme();
  const [customers, setCustomers] = useState<CustomerRecord[]>(() => customerCache.getSync());
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(() => customerCache.getSync().length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');

  const [dialogVisible, setDialogVisible] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (q = '', isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else if (customerCache.getSync().length === 0) setLoading(true);
    setErrorMsg('');
    try {
      const list = await customersApi.list(q);
      setCustomers(list);
      if (!q.trim()) void customerCache.set(list);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('');
  }, [load]);

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || (c.phone || '').includes(q);
  });

  const handleCreate = async () => {
    if (!name.trim()) {
      setErrorMsg('Customer name is required.');
      return;
    }
    setSaving(true);
    try {
      const created = await customersApi.create({
        name: name.trim(),
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
        openingBalancePaise: openingBalance.trim() ? rupeesToPaise(openingBalance) : 0,
      });
      const updated = [...customers, created].sort((a, b) => a.name.localeCompare(b.name));
      setCustomers(updated);
      void customerCache.set(updated);
      setName('');
      setPhone('');
      setAddress('');
      setOpeningBalance('');
      setDialogVisible(false);
      setSnackMsg(`Added ${created.name}`);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: palette.background }]}>
      <View style={styles.searchWrap}>
        <Searchbar
          placeholder="Search fisher name or mobile..."
          value={search}
          onChangeText={setSearch}
          style={[styles.searchBar, { backgroundColor: palette.surface, borderColor: palette.cardBorder }]}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void load('', true)} />
        }
      >
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void load('')} /> : null}
        {loading && !refreshing && customers.length === 0 ? (
          <AnimatedLoader message="Loading customers..." />
        ) : null}

        {filtered.map((c) => {
          const isAdvance = c.currentBalancePaise < 0;
          const isDue = c.currentBalancePaise > 0;
          const balColor = isDue
            ? palette.danger
            : isAdvance
            ? palette.success
            : palette.textSecondary;
          const balBg = isDue
            ? palette.dangerSoft
            : isAdvance
            ? palette.successSoft
            : palette.surfaceVariant;

          return (
            <FadeSlideIn key={c._id} delay={filtered.indexOf(c) < 8 ? filtered.indexOf(c) * 35 : 0} offsetY={10}>
              <Pressable
                onPress={() =>
                  navigation.navigate('CustomerLedger', {
                    customerId: c._id,
                    customerName: c.name,
                  })
                }
                style={({ pressed }) => [
                  styles.card,
                  {
                    backgroundColor: pressed ? palette.surfaceVariant : palette.surface,
                    borderColor: palette.cardBorder,
                  },
                ]}
              >
              <View style={[styles.avatar, { backgroundColor: palette.primaryDark }]}>
                <Text style={{ color: palette.goldLight, fontWeight: '800', fontSize: 15 }}>
                  {getInitials(c.name)}
                </Text>
              </View>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text
                  variant="titleMedium"
                  numberOfLines={1}
                  style={{ fontWeight: '800', color: palette.textPrimary }}
                >
                  {c.name}
                </Text>
                <Text variant="bodySmall" style={{ color: palette.textSecondary, marginTop: 2 }}>
                  {c.phone || 'No mobile'} · {c.billCount ?? 0} bill(s)
                </Text>
              </View>
              <View style={[styles.balancePill, { backgroundColor: balBg }]}>
                <Text style={{ fontSize: 9.5, fontWeight: '700', color: balColor, letterSpacing: 0.4 }}>
                  {isAdvance ? 'ADVANCE' : isDue ? 'DUE' : 'SETTLED'}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ fontSize: 14, fontWeight: '800', color: balColor, marginTop: 1 }}
                >
                  {formatINR(c.currentBalancePaise)}
                </Text>
              </View>
              </Pressable>
            </FadeSlideIn>
          );
        })}

        {!loading && filtered.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons
              name="account-group-outline"
              size={44}
              color={palette.textSecondary}
            />
            <Text style={{ color: palette.textPrimary, fontWeight: '700', marginTop: 10 }}>
              {search.trim() ? 'No matching customer found' : 'No customers added yet'}
            </Text>
            <Text style={{ color: palette.textSecondary, marginTop: 4, textAlign: 'center' }}>
              Tap + New Customer below to add a customer.
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <FAB
        icon="account-plus"
        label="New Customer"
        style={[styles.fab, { backgroundColor: palette.primaryDark }]}
        color={palette.goldLight}
        onPress={() => {
          setName('');
          setPhone('');
          setAddress('');
          setOpeningBalance('');
          setDialogVisible(true);
        }}
      />

      <Portal>
        <Dialog visible={dialogVisible} onDismiss={() => setDialogVisible(false)}>
          <Dialog.Title>New Customer</Dialog.Title>
          <Dialog.Content>
            <TextInput
              mode="outlined"
              label="Customer Name *"
              value={name}
              onChangeText={setName}
              style={styles.input}
            />
            <TextInput
              mode="outlined"
              label="Mobile Number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              style={styles.input}
            />
            <TextInput
              mode="outlined"
              label="Address"
              value={address}
              onChangeText={setAddress}
              style={styles.input}
            />
            <TextInput
              mode="outlined"
              label="Opening Balance (₹)"
              value={openingBalance}
              onChangeText={(v) => setOpeningBalance(formatIndianNumberInput(v))}
              keyboardType="decimal-pad"
              placeholder="0"
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDialogVisible(false)}>Cancel</Button>
            <Button mode="contained" loading={saving} onPress={() => void handleCreate()}>
              Save Customer
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Snackbar visible={!!snackMsg} onDismiss={() => setSnackMsg('')} duration={2500}>
        {snackMsg}
      </Snackbar>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  searchWrap: { padding: 12, paddingBottom: 6, maxWidth: 680, width: '100%', alignSelf: 'center' },
  searchBar: { borderWidth: 1, elevation: 1 },
  content: { padding: 12, paddingTop: 6, paddingBottom: 100, maxWidth: 680, width: '100%', alignSelf: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
    elevation: 2,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },
  balancePill: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'flex-end',
    minWidth: 88,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 20,
  },
  input: { marginBottom: 10 },
  fab: { position: 'absolute', right: 18, bottom: 22 },
});
