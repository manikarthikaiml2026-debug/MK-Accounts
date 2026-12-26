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
                    borderColor: active ? palette.gold : 'transparent',
                    borderWidth: active ? 2 : 0,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active || done ? '#FFFFFF' : palette.textSecondary,
                    fontWeight: '800',
                    fontSize: 12,
                  }}
                >
                  {done ? '✓' : item.step}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: active ? '800' : '600',
                  color: active ? palette.primary : palette.textSecondary,
                  marginTop: 4,
                  letterSpacing: 0.2,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
            {idx < STEPS.length - 1 ? (
              <View
                style={[
                  styles.line,
                  { backgroundColor: done ? palette.gold : palette.cardBorder },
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  stepItem: {
    alignItems: 'center',
    minWidth: 54,
  },
  circle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    flex: 1,
    height: 2.5,
    marginBottom: 16,
    borderRadius: 2,
  },
});
