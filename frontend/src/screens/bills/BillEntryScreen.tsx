import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import {
  ActivityIndicator,
  Button,
  Chip,
  IconButton,
  Modal,
  Portal,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { billsApi } from '../../api/billsApi';
import { customersApi } from '../../api/customersApi';
import { getApiErrorMessage } from '../../api/client';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import { BillStepper } from '../../components/BillStepper';
import { ErrorBanner } from '../../components/ErrorBanner';
import { TupleShareCard, type TupleShareData } from '../../components/TupleShareCard';
import { useSettings } from '../../context/SettingsContext';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { CustomerRecord } from '../../types/api';
import { makeClientRequestId, rupeesToPaise } from '../../utils/calculation';
import {
  formatDateInputMask,
  formatIndianNumberInput,
  formatINR,
  parseDMYToISO,
  toDMYDateInput,
} from '../../utils/format';
import { offlineQueue } from '../../utils/offlineQueue';
import { preloadPdfLogo, shareTupleOnWhatsApp } from '../../utils/pdfTemplate';
import { customerCache } from '../../utils/storage';

type Props = NativeStackScreenProps<RootStackParamList, 'BillEntry'>;

interface DraftRow {
  localId: string;
  particulars: string;
  count: string;
  boxes: string;
  boxWeight: string;
  totalWeight: string;
  isManualTotal: boolean;
}

function emptyRow(): DraftRow {
  return {
    localId: makeClientRequestId('row'),
    particulars: '',
    count: '',
    boxes: '',
    boxWeight: '',
    totalWeight: '',
    isManualTotal: false,
  };
}

export const BillEntryScreen: React.FC<Props> = ({ route, navigation }) => {
  const existingBillId = route.params?.billId;
  const { settings } = useSettings();
  const { palette } = useAppTheme();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sharingTuple, setSharingTuple] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [snackMsg, setSnackMsg] = useState('');
  const tupleCardRef = useRef<View | null>(null);

  const [customers, setCustomers] = useState<CustomerRecord[]>(() => customerCache.getSync());
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customerPickerVisible, setCustomerPickerVisible] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerOpening, setNewCustomerOpening] = useState('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(toDMYDateInput(new Date()));
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('');
  const [remarks, setRemarks] = useState('');
  const [rows, setRows] = useState<DraftRow[]>([emptyRow()]);

  const loadData = useCallback(async () => {
    setErrorMsg('');
    const cached = await customerCache.get();
    if (cached.length > 0) {
      setCustomers(cached);
      if (!existingBillId) {
        // Show New Tuple form instantly while fetching next number + fresh customers in parallel!
        setLoading(false);
      }
    } else {
      setLoading(true);
    }

    try {
      if (existingBillId) {
        const [custList, full] = await Promise.all([
          customersApi.list(),
          billsApi.getById(existingBillId),
        ]);
        setCustomers(custList);
        void customerCache.set(custList);

        const b = full.bill;
        setBillNumber(b.billNumber);
        setBillDate(toDMYDateInput(new Date(b.billDate)));
        setVehicleNumber(b.vehicleNumber);
        setDriverName(b.driverName || '');
        setDriverMobile(b.driverMobile || '');
        setRemarks(b.remarks || '');

        const cId = typeof b.customerId === 'object' ? b.customerId._id : b.customerId;
        const found = custList.find((c) => c._id === cId) || null;
        setSelectedCustomer(found);

        setRows(
          full.items.length > 0
            ? full.items.map((it) => ({
                localId: makeClientRequestId('row'),
                particulars: it.particulars,
                count: it.count || '',
                boxes: String(it.boxes),
                boxWeight:
                  it.boxWeight !== undefined && it.boxWeight !== null ? String(it.boxWeight) : '',
                totalWeight: String(it.totalWeight),
                isManualTotal: Boolean(it.isManualTotalWeight),
              }))
            : [emptyRow()]
        );
      } else {
        const shouldFetchCustomers = !customerCache.isFresh();
        setCustomersLoading(cached.length === 0);
        const [nextNum, custList] = await Promise.all([
          billsApi.nextNumber(),
          shouldFetchCustomers ? customersApi.list() : Promise.resolve(cached),
        ]);
        if (shouldFetchCustomers) {
          setCustomers(custList);
          void customerCache.set(custList);
        }
        setBillNumber(nextNum);
      }
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setCustomersLoading(false);
      setLoading(false);
    }
  }, [existingBillId]);

  useEffect(() => {
    preloadPdfLogo();
    void loadData();
  }, [loadData]);

  const updateRow = (localId: string, patch: Partial<DraftRow>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.localId !== localId) return r;
        const updated = { ...r, ...patch };
        // Auto-calculate totalWeight when boxes or boxWeight changes (unless user manually edited total)
        if ('boxes' in patch || 'boxWeight' in patch) {
          const b = Number(updated.boxes);
          const bw = Number(updated.boxWeight);
          if (updated.boxWeight.trim() !== '' && !Number.isNaN(b) && !Number.isNaN(bw)) {
            updated.totalWeight = (b * bw).toFixed(1);
            updated.isManualTotal = false;
          }
        }
        return updated;
      })
    );
  };

  const totalBoxes = rows.reduce((s, r) => s + (Number(r.boxes) || 0), 0);
  const totalWeight = rows.reduce((s, r) => s + (Number(r.totalWeight) || 0), 0);

  const addNamedRow = (particularsLabel: string) => {
    setRows((prev) => {
      const emptyIdx = prev.findIndex((r) => r.particulars.trim() === '');
      if (emptyIdx >= 0) {
        return prev.map((r, i) => (i === emptyIdx ? { ...r, particulars: particularsLabel } : r));
      }
      return [...prev, { ...emptyRow(), particulars: particularsLabel }];
    });
  };

  const tuplePreviewData: TupleShareData = {
    businessName: settings?.businessName || 'APARNA SEA FOODS',
    gstin: settings?.gstin || '37AQFPM9201L1ZK',
    contactPhone: settings?.contactPhone || '',
    billNumber: billNumber.trim() || '-',
    billDate: billDate.trim(),
    customerName: selectedCustomer?.name || 'Customer',
    vehicleNumber: vehicleNumber.trim().toUpperCase() || '-',
    driverName: driverName.trim() || undefined,
    driverMobile: driverMobile.trim() || undefined,
    remarks: remarks.trim() || undefined,
    items: rows
      .filter((r) => r.particulars.trim().length > 0)
      .map((r, idx) => ({
        serialNumber: idx + 1,
        particulars: r.particulars.trim(),
        count: r.count.trim() || undefined,
        boxes: Number(r.boxes) || 0,
        boxWeight: r.boxWeight.trim() !== '' ? Number(r.boxWeight) : undefined,
        totalWeight: Number(r.totalWeight) || 0,
      })),
    totalBoxes,
    totalGrossWeight: totalWeight,
  };

  const handleShareTuple = async () => {
    setErrorMsg('');
    const validRows = rows.filter((r) => r.particulars.trim().length > 0);
    if (validRows.length === 0) {
      setErrorMsg('Add at least one particulars row before sharing the tuple.');
      return;
    }
    setSharingTuple(true);
    try {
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
        const safeNum = (billNumber.trim() || 'tuple').replace(/[^a-zA-Z0-9-_]/g, '_');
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
          dialogTitle: `Share Tuple #${billNumber || ''} on WhatsApp`,
          UTI: 'public.png',
        });
      } else {
        const res = await shareTupleOnWhatsApp(tuplePreviewData);
        if (res === 'downloaded') {
          setSnackMsg('Tuple card downloaded! Attach it in WhatsApp to send.');
        }
      }
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setSharingTuple(false);
    }
  };

  const handleQuickAddCustomer = async () => {
    if (!newCustomerName.trim()) {
      setErrorMsg('Please enter the customer name.');
      return;
    }
    setCreatingCustomer(true);
    try {
      const created = await customersApi.create({
        name: newCustomerName.trim(),
        phone: newCustomerPhone.trim() || undefined,
        openingBalancePaise: newCustomerOpening.trim() ? rupeesToPaise(newCustomerOpening) : 0,
      });
      const updatedList = [...customers, created].sort((a, b) => a.name.localeCompare(b.name));
      setCustomers(updatedList);
      void customerCache.set(updatedList);
      setSelectedCustomer(created);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNewCustomerOpening('');
      setQuickAddVisible(false);
      setCustomerPickerVisible(false);
      setSnackMsg(`Selected new customer: ${created.name}`);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setCreatingCustomer(false);
    }
  };

  const getInitials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'C';

  const saveBill = async (mode: 'draft' | 'save' | 'continue') => {
    setErrorMsg('');
    if (!selectedCustomer) {
      setErrorMsg('Please select a customer (To).');
      return;
    }
    const isoDate = parseDMYToISO(billDate);
    if (!isoDate) {
      setErrorMsg('Enter a valid Bill Date (DD/MM/YYYY).');
      return;
    }
    if (!vehicleNumber.trim()) {
      setErrorMsg('Please enter the Vehicle Number.');
      return;
    }

    const validRows = rows.filter((r) => r.particulars.trim().length > 0);
    if (validRows.length === 0) {
      setErrorMsg('Add at least one particulars row.');
      return;
    }

    const payloadItems = validRows.map((r) => ({
      particulars: r.particulars.trim(),
      count: r.count.trim() || undefined,
      boxes: Number(r.boxes) || 0,
      boxWeight: r.boxWeight.trim() !== '' ? Number(r.boxWeight) : null,
      totalWeight: r.totalWeight.trim() !== '' ? Number(r.totalWeight) : null,
    }));

    const payload = {
      billNumber: billNumber.trim() || undefined,
      billDate: isoDate,
      customerId: selectedCustomer._id,
      vehicleNumber: vehicleNumber.trim().toUpperCase(),
      driverName: driverName.trim(),
      driverMobile: driverMobile.trim(),
      items: payloadItems,
      remarks: remarks.trim() || undefined,
      status: mode === 'draft' ? ('draft' as const) : ('page1_saved' as const),
    };

    setSaving(true);
    try {
      const full = existingBillId
        ? await billsApi.update(existingBillId, payload)
        : await billsApi.create({
            ...payload,
            clientRequestId: makeClientRequestId('bill'),
          });

      const savedId = full.bill._id;

      if (mode === 'continue') {
        // Use navigate (NOT replace) so mobile Back button cleanly returns to Step 1!
        navigation.navigate('BillCalculation', { billId: savedId });
      } else {
        setSnackMsg(mode === 'draft' ? 'Draft saved!' : `Bill #${full.bill.billNumber} saved!`);
        if (!existingBillId) {
          navigation.setParams({ billId: savedId });
        }
      }
    } catch (err) {
      const msg = getApiErrorMessage(err);
      // Offer safe offline draft queueing when network is unreachable
      if (!existingBillId && msg.toLowerCase().includes('cannot reach')) {
        await offlineQueue.enqueue({
          clientRequestId: makeClientRequestId('offline_bill'),
          queuedAt: new Date().toISOString(),
          ...payload,
          customerName: selectedCustomer.name,
          status: 'draft',
        });
        setSnackMsg('Server unreachable — bill queued offline safely!');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const filteredCustomers = customers.filter((c) =>
    c.name.toLowerCase().includes(customerSearch.trim().toLowerCase()) ||
    (c.phone || '').includes(customerSearch.trim())
  );

  const quickParticulars = settings?.savedParticulars || ['3-5 kg', '1 kg', '½ kg'];

  if (loading) {
    return <AnimatedLoader message="Loading bill form..." />;
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <BillStepper
        current={1}
        onStepPress={
          existingBillId
            ? (step) => {
                if (step === 2) navigation.navigate('BillCalculation', { billId: existingBillId });
                if (step === 3) navigation.navigate('BillExpenses', { billId: existingBillId });
                if (step === 4) navigation.navigate('BillSummary', { billId: existingBillId });
              }
            : undefined
        }
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

        {/* Section A: Basic Details */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.cardBorder },
          ]}
        >
          <Text variant="titleMedium" style={[styles.sectionTitle, { color: palette.primary }]}>
            A. Bill of Supply — Basic Details
          </Text>

          <View style={styles.rowTwo}>
            <TextInput
              mode="outlined"
              label="Bill Number"
              value={billNumber}
              onChangeText={setBillNumber}
              autoCapitalize="characters"
              style={[styles.input, styles.half]}
            />
            <TextInput
              mode="outlined"
              label="Date (DD/MM/YYYY)"
              value={billDate}
              onChangeText={(v) => setBillDate(formatDateInputMask(v))}
              placeholder="DD/MM/YYYY"
              keyboardType="number-pad"
              style={[styles.input, styles.half]}
            />
          </View>

          {/* Native reliable dropdown trigger (no flaky disabled TextInput wrapper) */}
          <Pressable
            onPress={() => {
              setCustomerSearch('');
              setCustomerPickerVisible(true);
              // Silently refresh customer list if empty
              if (customers.length === 0) {
                setCustomersLoading(true);
                customersApi
                  .list()
                  .then((list) => {
                    setCustomers(list);
                    void customerCache.set(list);
                  })
                  .catch(() => undefined)
                  .finally(() => setCustomersLoading(false));
              }
            }}
            style={({ pressed }) => [
              styles.dropdownBtn,
              {
                backgroundColor: pressed ? palette.surfaceVariant : palette.surface,
                borderColor: selectedCustomer ? palette.primary : palette.cardBorder,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 11.5,
                  color: selectedCustomer ? palette.primary : palette.textSecondary,
                  fontWeight: '700',
                  marginBottom: 2,
                }}
              >
                Customer Name (To) *
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 15.5,
                  fontWeight: selectedCustomer ? '700' : '400',
                  color: selectedCustomer ? palette.textPrimary : palette.textSecondary,
                }}
              >
                {selectedCustomer ? selectedCustomer.name : 'Tap to select or add customer'}
              </Text>
            </View>
            <MaterialCommunityIcons
              name="chevron-down"
              size={24}
              color={palette.primary}
            />
          </Pressable>

          <TextInput
            mode="outlined"
            label="Vehicle Number *"
            value={vehicleNumber}
            onChangeText={setVehicleNumber}
            autoCapitalize="characters"
            style={styles.input}
          />

          <View style={styles.rowTwo}>
            <TextInput
              mode="outlined"
              label="Driver Name"
              value={driverName}
              onChangeText={setDriverName}
              style={[styles.input, styles.half]}
            />
            <TextInput
              mode="outlined"
              label="Driver Mobile"
              value={driverMobile}
              onChangeText={setDriverMobile}
              keyboardType="phone-pad"
              style={[styles.input, styles.half]}
            />
          </View>
        </View>

        {/* Section B: Particulars Table */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.cardBorder },
          ]}
        >
          <View style={styles.tableHeaderRow}>
            <Text variant="titleMedium" style={[styles.sectionTitle, { color: palette.primary, marginBottom: 0 }]}>
              B. Particulars
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Button
                mode="contained-tonal"
                icon="plus"
                compact
                style={{ marginRight: 6 }}
                onPress={() => addNamedRow('Meat')}
              >
                Add Meat
              </Button>
              <Button
                mode="text"
                icon="plus"
                compact
                onPress={() => setRows((prev) => [...prev, emptyRow()])}
              >
                Add Row
              </Button>
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 8 }}>
            {quickParticulars.map((label) => (
              <Chip
                key={label}
                compact
                style={{ marginRight: 6, backgroundColor: palette.surfaceVariant }}
                onPress={() => {
                  setRows((prev) => {
                    const emptyIdx = prev.findIndex((r) => r.particulars.trim() === '');
                    if (emptyIdx >= 0) {
                      return prev.map((r, i) => (i === emptyIdx ? { ...r, particulars: label } : r));
                    }
                    return [...prev, { ...emptyRow(), particulars: label }];
                  });
                }}
              >
                + {label}
              </Chip>
            ))}
          </ScrollView>

          <Text variant="labelSmall" style={{ color: palette.textSecondary, marginBottom: 4 }}>
            ← Swipe table left/right to fill all columns →
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View style={[styles.sheetTable, { borderColor: palette.cardBorder }]}>
              {/* Header row matching physical M.K. Fisheries Bill of Supply */}
              <View style={[styles.sheetHeaderRow, { backgroundColor: palette.primary }]}>
                <Text style={[styles.colSl, styles.sheetHeaderText]}>Sl No.</Text>
                <Text style={[styles.colPart, styles.sheetHeaderText]}>Particulars</Text>
                <Text style={[styles.colCount, styles.sheetHeaderText]}>Count</Text>
                <Text style={[styles.colBox, styles.sheetHeaderText]}>Box</Text>
                <Text style={[styles.colBoxWt, styles.sheetHeaderText]}>Box Wt</Text>
                <Text style={[styles.colTotalWt, styles.sheetHeaderText]}>Total Weight</Text>
                <Text style={[styles.colAct, styles.sheetHeaderText]}> </Text>
              </View>

              {rows.map((row, index) => (
                <View
                  key={row.localId}
                  style={[
                    styles.sheetDataRow,
                    {
                      backgroundColor:
                        index % 2 === 0 ? palette.surface : palette.background,
                      borderTopColor: palette.cardBorder,
                    },
                  ]}
                >
                  <View style={[styles.colSl, styles.cellCenter, { borderRightColor: palette.cardBorder }]}>
                    <Text style={{ fontWeight: '700', color: palette.textPrimary }}>{index + 1}</Text>
                  </View>
                  <View style={[styles.colPart, styles.cellPad, { borderRightColor: palette.cardBorder }]}>
                    <TextInput
                      mode="flat"
                      dense
                      underlineColor="transparent"
                      activeUnderlineColor={palette.primary}
                      placeholder="Item"
                      value={row.particulars}
                      onChangeText={(v) => updateRow(row.localId, { particulars: v })}
                      style={[styles.cellInput, { backgroundColor: 'transparent' }]}
                    />
                  </View>
                  <View style={[styles.colCount, styles.cellPad, { borderRightColor: palette.cardBorder }]}>
                    <TextInput
                      mode="flat"
                      dense
                      underlineColor="transparent"
                      activeUnderlineColor={palette.primary}
                      placeholder="-"
                      value={row.count}
                      onChangeText={(v) => updateRow(row.localId, { count: v })}
                      style={[styles.cellInput, { backgroundColor: 'transparent', textAlign: 'center' }]}
                    />
                  </View>
                  <View style={[styles.colBox, styles.cellPad, { borderRightColor: palette.cardBorder }]}>
                    <TextInput
                      mode="flat"
                      dense
                      underlineColor="transparent"
                      activeUnderlineColor={palette.primary}
                      placeholder="0"
                      value={row.boxes}
                      onChangeText={(v) => updateRow(row.localId, { boxes: v })}
                      keyboardType="decimal-pad"
                      style={[styles.cellInput, { backgroundColor: 'transparent', textAlign: 'right' }]}
                    />
                  </View>
                  <View style={[styles.colBoxWt, styles.cellPad, { borderRightColor: palette.cardBorder }]}>
                    <TextInput
                      mode="flat"
                      dense
                      underlineColor="transparent"
                      activeUnderlineColor={palette.primary}
                      placeholder="-"
                      value={row.boxWeight}
                      onChangeText={(v) => updateRow(row.localId, { boxWeight: v })}
                      keyboardType="decimal-pad"
                      style={[styles.cellInput, { backgroundColor: 'transparent', textAlign: 'right' }]}
                    />
                  </View>
                  <View style={[styles.colTotalWt, styles.cellPad, { borderRightColor: palette.cardBorder }]}>
                    <TextInput
                      mode="flat"
                      dense
                      underlineColor="transparent"
                      activeUnderlineColor={palette.primary}
                      placeholder="0.0"
                      value={row.totalWeight}
                      onChangeText={(v) =>
                        updateRow(row.localId, { totalWeight: v, isManualTotal: true })
                      }
                      keyboardType="decimal-pad"
                      style={[
                        styles.cellInput,
                        { backgroundColor: 'transparent', textAlign: 'right', fontWeight: '700' },
                      ]}
                    />
                  </View>
                  <View style={[styles.colAct, styles.cellCenter]}>
                    {rows.length > 1 ? (
                      <IconButton
                        icon="close"
                        iconColor={palette.danger}
                        size={16}
                        style={{ margin: 0 }}
                        onPress={() =>
                          setRows((prev) => prev.filter((r) => r.localId !== row.localId))
                        }
                      />
                    ) : null}
                  </View>
                </View>
              ))}

              {/* Totals footer row */}
              <View
                style={[
                  styles.sheetFooterRow,
                  { backgroundColor: palette.infoSoft, borderTopColor: palette.primary },
                ]}
              >
                <Text style={[styles.colSl, styles.footerText]}>{' '}</Text>
                <Text style={[styles.colPart, styles.footerText, { color: palette.primary }]}>
                  TOTAL
                </Text>
                <Text style={[styles.colCount, styles.footerText]}>{' '}</Text>
                <Text
                  style={[
                    styles.colBox,
                    styles.footerText,
                    { color: palette.primary, textAlign: 'right', paddingRight: 8 },
                  ]}
                >
                  {totalBoxes}
                </Text>
                <Text style={[styles.colBoxWt, styles.footerText]}>{' '}</Text>
                <Text
                  style={[
                    styles.colTotalWt,
                    styles.footerText,
                    { color: palette.primary, textAlign: 'right', paddingRight: 8 },
                  ]}
                >
                  {totalWeight.toFixed(1)}
                </Text>
                <Text style={[styles.colAct, styles.footerText]}>{' '}</Text>
              </View>
            </View>
          </ScrollView>

          <TextInput
            mode="outlined"
            label="Remarks (Optional)"
            value={remarks}
            onChangeText={setRemarks}
            multiline
            style={{ marginTop: 10 }}
          />
        </View>

        {/* Action Buttons */}
        <View style={styles.actions}>
          <View style={styles.rowTwo}>
            <Button
              mode="outlined"
              disabled={saving}
              onPress={() => void saveBill('draft')}
              style={[styles.half, { borderRadius: 12 }]}
            >
              Save Draft
            </Button>
            <Button
              mode="outlined"
              disabled={saving}
              onPress={() => void saveBill('save')}
              style={[styles.half, { borderRadius: 12 }]}
            >
              Save Bill
            </Button>
          </View>
          <Button
            mode="contained"
            loading={saving}
            disabled={saving}
            icon="arrow-right"
            contentStyle={{ flexDirection: 'row-reverse', paddingVertical: 6 }}
            onPress={() => void saveBill('continue')}
            style={{ marginTop: 10, borderRadius: 12 }}
          >
            Save & Continue to Calculation
          </Button>
          <Button
            mode="contained"
            icon="whatsapp"
            buttonColor="#16A34A"
            textColor="#FFFFFF"
            loading={sharingTuple}
            disabled={saving || sharingTuple}
            onPress={() => void handleShareTuple()}
            style={{ marginTop: 10, borderRadius: 12 }}
            contentStyle={{ paddingVertical: 5 }}
          >
            Share Tuple on WhatsApp
          </Button>
        </View>
      </ScrollView>

      {/* Off-screen Tuple Card (Particulars Only) for native Android/iOS PNG sharing */}
      {Platform.OS !== 'web' ? (
        <View style={{ position: 'absolute', left: -10000, top: 0, opacity: 1 }} pointerEvents="none">
          <TupleShareCard ref={tupleCardRef} data={tuplePreviewData} />
        </View>
      ) : null}

      {/* Redesigned Royal Customer Selector & New Customer Modal */}
      <Portal>
        <Modal
          visible={customerPickerVisible}
          onDismiss={() => {
            setQuickAddVisible(false);
            setCustomerPickerVisible(false);
          }}
          contentContainerStyle={[
            styles.pickerModal,
            { backgroundColor: palette.surface, borderColor: palette.gold },
          ]}
        >
          {/* Royal Header */}
          <View style={[styles.pickerHeader, { backgroundColor: palette.primaryDark }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.goldLight, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.4 }}>
                {quickAddVisible ? 'NEW ACCOUNT' : 'CHOOSE CUSTOMER'}
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 19, fontWeight: '800', marginTop: 1 }}>
                {quickAddVisible ? 'Add New Customer' : 'Select Customer'}
              </Text>
            </View>
            <IconButton
              icon="close"
              iconColor="#FFFFFF"
              size={22}
              style={{ margin: 0 }}
              onPress={() => {
                setQuickAddVisible(false);
                setCustomerPickerVisible(false);
              }}
            />
          </View>
          <View style={{ height: 2.5, backgroundColor: palette.gold }} />

          {!quickAddVisible ? (
            <View style={styles.pickerBody}>
              {/* Prominent New Customer Card */}
              <Pressable
                onPress={() => {
                  setNewCustomerName(customerSearch.trim());
                  setNewCustomerPhone('');
                  setNewCustomerOpening('');
                  setQuickAddVisible(true);
                }}
                style={({ pressed }) => [
                  styles.addCustBanner,
                  {
                    backgroundColor: pressed ? palette.surfaceVariant : palette.goldSoft,
                    borderColor: palette.gold,
                  },
                ]}
              >
                <View style={[styles.addCustIcon, { backgroundColor: palette.primaryDark }]}>
                  <MaterialCommunityIcons name="account-plus" size={20} color={palette.goldLight} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', color: palette.primaryDark, fontSize: 15 }}>
                    {customerSearch.trim()
                      ? `Add "${customerSearch.trim()}" as New Customer`
                      : 'Add New Customer'}
                  </Text>
                  <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
                    Create a separate account & ledger for this fisher
                  </Text>
                </View>
                <MaterialCommunityIcons name="plus-circle" size={22} color={palette.gold} />
              </Pressable>

              {/* Search Input */}
              <TextInput
                mode="outlined"
                dense
                placeholder="Search saved customers by name or mobile..."
                value={customerSearch}
                onChangeText={setCustomerSearch}
                left={<TextInput.Icon icon="magnify" />}
                right={
                  customerSearch ? (
                    <TextInput.Icon icon="close" onPress={() => setCustomerSearch('')} />
                  ) : undefined
                }
                style={{ marginBottom: 10 }}
              />

              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: palette.textSecondary,
                  letterSpacing: 0.8,
                  marginBottom: 8,
                }}
              >
                SAVED CUSTOMERS ({filteredCustomers.length})
              </Text>

              <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
                {customersLoading && filteredCustomers.length === 0 ? (
                  <ActivityIndicator style={{ marginVertical: 20 }} />
                ) : null}

                {filteredCustomers.map((c) => {
                  const isSelected = selectedCustomer?._id === c._id;
                  const balColor =
                    c.currentBalancePaise > 0
                      ? palette.danger
                      : c.currentBalancePaise < 0
                      ? palette.success
                      : palette.textSecondary;
                  return (
                    <Pressable
                      key={c._id}
                      onPress={() => {
                        setSelectedCustomer(c);
                        setCustomerPickerVisible(false);
                      }}
                      style={({ pressed }) => [
                        styles.customerCard,
                        {
                          backgroundColor: isSelected
                            ? palette.infoSoft
                            : pressed
                            ? palette.surfaceVariant
                            : palette.background,
                          borderColor: isSelected ? palette.gold : palette.cardBorder,
                          borderWidth: isSelected ? 1.5 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.avatarCircle,
                          {
                            backgroundColor: isSelected ? palette.primaryDark : '#E1EDF2',
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: isSelected ? palette.goldLight : palette.primary,
                            fontWeight: '800',
                            fontSize: 14,
                          }}
                        >
                          {getInitials(c.name)}
                        </Text>
                      </View>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: palette.textPrimary,
                            fontWeight: '800',
                            fontSize: 15,
                          }}
                        >
                          {c.name}
                        </Text>
                        <Text style={{ color: palette.textSecondary, fontSize: 12, marginTop: 1 }}>
                          {c.phone || 'No mobile'} · {c.billCount ?? 0} bill(s)
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 10, color: palette.textSecondary, fontWeight: '600' }}>
                          {c.currentBalancePaise < 0 ? 'ADVANCE' : 'BALANCE'}
                        </Text>
                        <Text style={{ fontSize: 13.5, fontWeight: '800', color: balColor }}>
                          {formatINR(c.currentBalancePaise)}
                        </Text>
                      </View>
                      {isSelected ? (
                        <MaterialCommunityIcons
                          name="check-circle"
                          size={20}
                          color={palette.gold}
                          style={{ marginLeft: 6 }}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}

                {!customersLoading && filteredCustomers.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <MaterialCommunityIcons
                      name="account-search-outline"
                      size={32}
                      color={palette.textSecondary}
                    />
                    <Text style={{ color: palette.textSecondary, marginTop: 6, textAlign: 'center' }}>
                      No saved customer matches "{customerSearch}".{'\n'}Tap the gold box above to add them!
                    </Text>
                  </View>
                ) : null}
              </ScrollView>
            </View>
          ) : (
            <View style={styles.pickerBody}>
              <TextInput
                mode="outlined"
                label="Customer / Fisher Name *"
                value={newCustomerName}
                onChangeText={setNewCustomerName}
                autoFocus
                style={styles.input}
              />
              <TextInput
                mode="outlined"
                label="Mobile Number (Optional)"
                value={newCustomerPhone}
                onChangeText={setNewCustomerPhone}
                keyboardType="phone-pad"
                style={styles.input}
              />
              <TextInput
                mode="outlined"
                label="Opening Balance (₹, Optional)"
                placeholder="0"
                value={newCustomerOpening}
                onChangeText={(v) => setNewCustomerOpening(formatIndianNumberInput(v))}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              <View style={[styles.rowTwo, { marginTop: 8 }]}>
                <Button
                  mode="outlined"
                  onPress={() => setQuickAddVisible(false)}
                  style={{ width: '48%', borderRadius: 12 }}
                >
                  Back to List
                </Button>
                <Button
                  mode="contained"
                  loading={creatingCustomer}
                  disabled={creatingCustomer}
                  onPress={() => void handleQuickAddCustomer()}
                  style={{ width: '48%', borderRadius: 12 }}
                >
                  Save & Select
                </Button>
              </View>
            </View>
          )}
        </Modal>
      </Portal>

      <Snackbar visible={!!snackMsg} onDismiss={() => setSnackMsg('')} duration={2800}>
        {snackMsg}
      </Snackbar>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 12, paddingBottom: 36, maxWidth: 680, width: '100%', alignSelf: 'center' },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  sectionTitle: {
    fontWeight: '700',
    marginBottom: 12,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: { marginBottom: 10 },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.3,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 10,
    minHeight: 58,
  },
  rowTwo: { flexDirection: 'row', justifyContent: 'space-between' },
  rowThree: { flexDirection: 'row', justifyContent: 'space-between' },
  half: { width: '48.3%' },
  sheetTable: {
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
    minWidth: 590,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
  },
  sheetHeaderText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  sheetDataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    minHeight: 46,
  },
  sheetFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 2,
    paddingVertical: 10,
  },
  footerText: {
    fontWeight: '800',
    fontSize: 13,
    paddingHorizontal: 6,
  },
  colSl: { width: 48 },
  colPart: { width: 150 },
  colCount: { width: 72 },
  colBox: { width: 72 },
  colBoxWt: { width: 88 },
  colTotalWt: { width: 112 },
  colAct: { width: 40 },
  cellCenter: { alignItems: 'center', justifyContent: 'center', borderRightWidth: 1 },
  cellPad: { borderRightWidth: 1, paddingHorizontal: 2 },
  cellInput: { height: 40, fontSize: 13, paddingHorizontal: 4 },
  actions: {
    marginTop: 4,
  },
  pickerModal: {
    marginHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: 'hidden',
    maxWidth: 520,
    width: '92%',
    alignSelf: 'center',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  pickerBody: {
    padding: 16,
  },
  addCustBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1.2,
    padding: 12,
    marginBottom: 12,
  },
  addCustIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  customerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
});
