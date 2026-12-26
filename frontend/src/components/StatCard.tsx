import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '../context/ThemeContext';

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  accentColor?: string;
  softBg?: string;
  fullWidth?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  accentColor,
  softBg,
  fullWidth = false,
}) => {
  const { palette } = useAppTheme();
  const iconColor = accentColor || palette.primary;
  const iconBg = softBg || palette.infoSoft;

  return (
    <View
      style={[
        styles.card,
        fullWidth && styles.fullWidth,
        {
          backgroundColor: palette.surface,
          borderColor: palette.cardBorder,
        },
      ]}
    >
      <View style={styles.topRow}>
        <Text
          variant="labelMedium"
          numberOfLines={1}
          style={{ color: palette.textSecondary, flex: 1 }}
        >
          {title}
        </Text>
        <View style={[styles.iconBadge, { backgroundColor: iconBg }]}>
          <MaterialCommunityIcons name={icon} size={18} color={iconColor} />
        </View>
      </View>
      <Text
        variant="titleLarge"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.value, { color: accentColor || palette.textPrimary }]}
      >
        {value}
      </Text>
      {subtitle ? (
        <Text variant="bodySmall" numberOfLines={1} style={{ color: palette.textSecondary }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '48.2%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
    elevation: 1,
  },
  fullWidth: {
    width: '100%',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  value: {
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 2,
  },
});
