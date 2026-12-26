import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Dialog, Portal, Text, TextInput } from 'react-native-paper';
import { useAppTheme } from '../context/ThemeContext';
import type { DateRangePreset } from '../types/api';
import { isValidISODate, toISODateInput } from '../utils/format';

interface DateFilterBarProps {
  selectedPreset: DateRangePreset;
  customFrom: string;
  customTo: string;
  onSelectPreset: (preset: DateRangePreset) => void;
  onApplyCustom: (from: string, to: string) => void;
}

const PRESETS: { key: DateRangePreset; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom Range' },
];

export const DateFilterBar: React.FC<DateFilterBarProps> = ({
  selectedPreset,
  customFrom,
  customTo,
  onSelectPreset,
  onApplyCustom,
}) => {
  const { palette } = useAppTheme();
  const [dialogVisible, setDialogVisible] = useState(false);
  const [fromDraft, setFromDraft] = useState(customFrom || toISODateInput(new Date()));
  const [toDraft, setToDraft] = useState(customTo || toISODateInput(new Date()));
  const [error, setError] = useState('');

  const handlePress = (key: DateRangePreset) => {
    if (key === 'custom') {
      setFromDraft(customFrom || toISODateInput(new Date()));
      setToDraft(customTo || toISODateInput(new Date()));
      setError('');
      setDialogVisible(true);
      return;
    }
    onSelectPreset(key);
  };

  const handleApply = () => {
    if (!isValidISODate(fromDraft.trim()) || !isValidISODate(toDraft.trim())) {
      setError('Enter valid dates in YYYY-MM-DD format.');
      return;
    }
    setError('');
    setDialogVisible(false);
    onApplyCustom(fromDraft.trim(), toDraft.trim());
  };

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {PRESETS.map((item) => {
          const active = selectedPreset === item.key;
          return (
            <Chip
              key={item.key}
              selected={active}
              showSelectedCheck={false}
              onPress={() => handlePress(item.key)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.primary : palette.surface,
                  borderColor: active ? palette.primary : palette.cardBorder,
                },
              ]}
              textStyle={{
                color: active ? '#FFFFFF' : palette.textPrimary,
                fontWeight: active ? '700' : '500',
                fontSize: 13,
              }}
            >
              {item.key === 'custom' && active && customFrom && customTo
                ? `${customFrom} → ${customTo}`
                : item.label}
            </Chip>
          );
        })}
      </ScrollView>

      <Portal>
        <Dialog visible={dialogVisible} onDismiss={() => setDialogVisible(false)}>
          <Dialog.Title>Custom Date Range</Dialog.Title>
          <Dialog.Content>
            <TextInput
              mode="outlined"
              label="From Date (YYYY-MM-DD)"
              value={fromDraft}
              onChangeText={setFromDraft}
              placeholder="2026-12-01"
              style={styles.input}
            />
            <TextInput
              mode="outlined"
              label="To Date (YYYY-MM-DD)"
              value={toDraft}
              onChangeText={setToDraft}
              placeholder="2026-12-26"
              style={styles.input}
            />
            {error ? (
              <Text variant="bodySmall" style={{ color: palette.danger, marginTop: 4 }}>
                {error}
              </Text>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDialogVisible(false)}>Cancel</Button>
            <Button mode="contained" onPress={handleApply}>
              Apply
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  chip: {
    marginRight: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  input: {
    marginBottom: 10,
  },
});
