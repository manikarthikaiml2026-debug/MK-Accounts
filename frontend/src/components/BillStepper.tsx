import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useAppTheme } from '../context/ThemeContext';

interface BillStepperProps {
  current: 1 | 2 | 3 | 4;
  onStepPress?: (step: 1 | 2 | 3 | 4) => void;
}

const STEPS: Array<{ step: 1 | 2 | 3 | 4; label: string }> = [
  { step: 1, label: 'Bill' },
  { step: 2, label: 'Calc' },
  { step: 3, label: 'Expenses' },
  { step: 4, label: 'Summary' },
];

export const BillStepper: React.FC<BillStepperProps> = ({ current, onStepPress }) => {
  const { palette } = useAppTheme();

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: palette.surface, borderBottomColor: palette.cardBorder },
      ]}
    >
      {STEPS.map((item, idx) => {
        const active = item.step === current;
        const done = item.step < current;
        return (
          <React.Fragment key={item.step}>
            <Pressable
              disabled={!onStepPress}
              onPress={() => onStepPress?.(item.step)}
              style={styles.stepItem}
            >
              <View
                style={[
                  styles.circle,
                  {
                    backgroundColor: active
                      ? palette.primary
                      : done
                      ? palette.success
                      : palette.surfaceVariant,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active || done ? '#FFFFFF' : palette.textSecondary,
                    fontWeight: '700',
                    fontSize: 12,
                  }}
                >
                  {done ? '✓' : item.step}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: active ? '700' : '500',
                  color: active ? palette.primary : palette.textSecondary,
                  marginTop: 3,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
            {idx < STEPS.length - 1 ? (
              <View
                style={[
                  styles.line,
                  { backgroundColor: done ? palette.success : palette.cardBorder },
                ]}
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  stepItem: {
    alignItems: 'center',
    minWidth: 52,
  },
  circle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    flex: 1,
    height: 2,
    marginBottom: 14,
  },
});
