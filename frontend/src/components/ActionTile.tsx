import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '../context/ThemeContext';

interface ActionTileProps {
  title: string;
  subtitle: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
  highlighted?: boolean;
  badgeText?: string;
}

export const ActionTile: React.FC<ActionTileProps> = ({
  title,
  subtitle,
  icon,
  onPress,
  highlighted = false,
  badgeText,
}) => {
  const { palette } = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: palette.surfaceVariant }}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: highlighted ? palette.primary : palette.surface,
          borderColor: highlighted ? palette.primaryDark : palette.cardBorder,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.iconWrap,
          { backgroundColor: highlighted ? 'rgba(255,255,255,0.18)' : palette.infoSoft },
        ]}
      >
        <MaterialCommunityIcons
          name={icon}
          size={24}
          color={highlighted ? '#FFFFFF' : palette.primary}
        />
      </View>
      <View style={styles.textWrap}>
        <View style={styles.titleRow}>
          <Text
            variant="titleSmall"
            style={[styles.title, { color: highlighted ? '#FFFFFF' : palette.textPrimary }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {badgeText ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: highlighted ? 'rgba(255,255,255,0.22)' : palette.surfaceVariant },
              ]}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: '700',
                  color: highlighted ? '#FFFFFF' : palette.primary,
                }}
              >
                {badgeText}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          variant="bodySmall"
          style={{ color: highlighted ? 'rgba(255,255,255,0.85)' : palette.textSecondary }}
          numberOfLines={1}
        >
          {subtitle}
        </Text>
      </View>
      <MaterialCommunityIcons
        name="chevron-right"
        size={22}
        color={highlighted ? 'rgba(255,255,255,0.85)' : palette.textSecondary}
      />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 10,
    elevation: 1,
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  textWrap: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  title: {
    fontWeight: '700',
    marginRight: 8,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
});
