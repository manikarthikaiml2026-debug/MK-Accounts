import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button, Dialog, Portal, Text, TextInput } from 'react-native-paper';
import { useAppTheme } from '../context/ThemeContext';
import { FONT } from '../theme/theme';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  requireConfirmationText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  requireConfirmationText,
  onConfirm,
  onCancel,
}) => {
  const { palette } = useAppTheme();
  const [typedCode, setTypedCode] = useState('');

  useEffect(() => {
    if (!visible) {
      setTypedCode('');
    }
  }, [visible]);

  const isConfirmed =
    !requireConfirmationText ||
    typedCode.trim().toUpperCase() === requireConfirmationText.toUpperCase();

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={onCancel}
        style={[
          styles.dialog,
          {
            backgroundColor: palette.surface,
            borderColor: palette.cardBorder,
          },
        ]}
      >
        <Dialog.Title style={[styles.title, { color: palette.textPrimary }]}>{title}</Dialog.Title>
        <Dialog.Content>
          <Text style={[styles.message, { color: palette.textSecondary }]}>{message}</Text>
          {requireConfirmationText ? (
            <TextInput
              mode="outlined"
              dense
              label="Enter security code"
              value={typedCode}
              onChangeText={setTypedCode}
              autoCapitalize="characters"
              secureTextEntry
              style={{ marginTop: 12 }}
            />
          ) : null}
        </Dialog.Content>
        <Dialog.Actions style={styles.actions}>
          <Button
            mode="outlined"
            textColor={palette.textPrimary}
            style={[styles.btn, { borderColor: palette.cardBorder }]}
            onPress={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            mode="contained"
            buttonColor={destructive ? palette.danger : palette.primary}
            textColor="#FFFFFF"
            disabled={!isConfirmed}
            style={styles.btn}
            onPress={onConfirm}
          >
            {confirmLabel}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
};

const styles = StyleSheet.create({
  dialog: {
    borderRadius: 16,
    borderWidth: 1,
    maxWidth: 420,
    width: '90%',
    alignSelf: 'center',
  },
  title: {
    fontFamily: FONT.bold,
    fontSize: 18,
  },
  message: {
    fontFamily: FONT.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    gap: 8,
  },
  btn: {
    borderRadius: 10,
  },
});
