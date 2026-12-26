import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Dialog,
  FAB,
  Portal,
  Searchbar,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { customersApi } from '../../api/customersApi';
import { getApiErrorMessage } from '../../api/client';
import { ErrorBanner } from '../../components/ErrorBanner';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { CustomerRecord } from '../../types/api';
import { rupeesToPaise } from '../../utils/calculation';
import { formatINR } from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'Customers'>;

export const CustomersScreen: React.FC<Props> = ({ navigation }) => {
  const { palette } = useAppTheme();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');

  // Add Customer Dialog
  const [dialogVisible, setDialogVisible] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (q = '', isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const list = await customersApi.list(q);
      setCustomers(list);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(search), 200);
    return () => clearTimeout(t);
  }, [search, load]);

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
      setName('');
      setPhone('');
      setAddress('');
      setOpeningBalance('');
      setDialogVisible(false);
      setSnackMsg(`Added ${created.name}`);
      void load(search);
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
          placeholder="Search customer name or phone..."
          value={search}
          onChangeText={setSearch}
          style={{ backgroundColor: palette.surface }}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void load(search, true)} />
        }
      >
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void load(search)} /> : null}
        {loading && !refreshing ? <ActivityIndicator style={{ marginVertical: 20 }} /> : null}

        {customers.map((c) => (
          <Pressable
            key={c._id}
            onPress={() =>
              navigation.navigate('CustomerLedger', {
                customerId: c._id,
                customerName: c.name,
              })
            }
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.cardBorder },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={{ fontWeight: '700', color: palette.textPrimary }}>
                {c.name}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textSecondary, marginTop: 2 }}>
                {c.phone || 'No mobile'} · {c.billCount ?? 0} bill(s)
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text variant="labelSmall" style={{ color: palette.textSecondary }}>
                Balance
              </Text>
              <Text
                variant="titleMedium"
                style={{
                  fontWeight: '800',
                  color:
                    c.currentBalancePaise > 0
                      ? palette.danger
                      : c.currentBalancePaise < 0
                      ? palette.success
                      : palette.textPrimary,
                }}
              >
                {formatINR(c.currentBalancePaise)}
              </Text>
            </View>
          </Pressable>
        ))}

        {!loading && customers.length === 0 ? (
          <Text style={{ textAlign: 'center', color: palette.textSecondary, marginTop: 32 }}>
            No customers yet. Tap + to add your first customer.
          </Text>
        ) : null}
      </ScrollView>

      <FAB
        icon="account-plus"
        style={[styles.fab, { backgroundColor: palette.primary }]}
        color="#FFFFFF"
        onPress={() => setDialogVisible(true)}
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
              onChangeText={setOpeningBalance}
              keyboardType="decimal-pad"
              placeholder="e.g. 5905073"
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDialogVisible(false)}>Cancel</Button>
            <Button mode="contained" loading={saving} onPress={() => void handleCreate()}>
              Save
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
  searchWrap: { padding: 14, paddingBottom: 6 },
  content: { padding: 12, paddingTop: 6, paddingBottom: 92, maxWidth: 680, width: '100%', alignSelf: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  input: { marginBottom: 10 },
  fab: { position: 'absolute', right: 18, bottom: 22 },
});
