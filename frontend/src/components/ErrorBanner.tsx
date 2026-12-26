import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '../context/ThemeContext';

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({ message, onRetry }) => {
  const { palette } = useAppTheme();

  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
      ]}
    >
      <MaterialCommunityIcons name="alert-circle-outline" size={20} color={palette.danger} />
      <Text variant="bodySmall" style={[styles.text, { color: palette.danger }]}>
        {message}
      </Text>
      {onRetry ? (
        <Button compact textColor={palette.danger} onPress={onRetry}>
          Retry
        </Button>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  text: {
    flex: 1,
    marginHorizontal: 8,
    fontWeight: '500',
  },
});
