import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Button, HelperText, Text, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useAppTheme } from '../../context/ThemeContext';
import { getApiErrorMessage } from '../../api/client';
import { ErrorBanner } from '../../components/ErrorBanner';

const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your mobile number or email'),
  password: z.string().min(1, 'Enter your password'),
});

const setupSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name'),
    phone: z.string().trim().min(10, 'Enter a valid mobile number').optional().or(z.literal('')),
    email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
    password: z.string().min(6, 'Password must be at least 6 characters'),
  })
  .refine((d) => Boolean(d.email || d.phone), {
    message: 'Enter a mobile number or email',
    path: ['phone'],
  });

type LoginForm = z.infer<typeof loginSchema>;
type SetupForm = z.infer<typeof setupSchema>;

export const LoginScreen: React.FC = () => {
  const { signIn, setupAdmin, needsSetup } = useAuth();
  const { appName, businessName, businessAddress } = useSettings();
  const { palette } = useAppTheme();

  const [secureEntry, setSecureEntry] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isSetup = needsSetup === true;

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const setupForm = useForm<SetupForm>({
    resolver: zodResolver(setupSchema),
    defaultValues: { name: '', phone: '', email: '', password: '' },
  });

  const handleLogin = async (values: LoginForm) => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await signIn(values.identifier, values.password);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (values: SetupForm) => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await setupAdmin({
        name: values.name,
        phone: values.phone || undefined,
        email: values.email || undefined,
        password: values.password,
      });
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.primary }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.brandHeader}>
          <View style={styles.logoCircle}>
            <MaterialCommunityIcons name="fish" size={38} color={palette.primary} />
          </View>
          <Text variant="headlineLarge" style={styles.appTitle}>
            {appName}
          </Text>
          <Text variant="titleMedium" style={styles.businessName}>
            {businessName}
          </Text>
          <Text variant="bodySmall" style={styles.businessMeta}>
            {businessAddress}
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.cardBorder },
          ]}
        >
          <Text variant="titleLarge" style={[styles.cardTitle, { color: palette.textPrimary }]}>
            {isSetup ? 'Create Owner Account' : 'Sign In'}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 16 }}>
            {isSetup
              ? 'Set up your login once to get started.'
              : 'Enter your mobile number or email to continue.'}
          </Text>

          {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

          {!isSetup ? (
            <>
              <Controller
                control={loginForm.control}
                name="identifier"
                render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
                  <View style={styles.fieldWrap}>
                    <TextInput
                      mode="outlined"
                      label="Mobile Number or Email"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      autoCapitalize="none"
                      left={<TextInput.Icon icon="account-outline" />}
                      error={!!error}
                    />
                    {error ? <HelperText type="error">{error.message}</HelperText> : null}
                  </View>
                )}
              />

              <Controller
                control={loginForm.control}
                name="password"
                render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
                  <View style={styles.fieldWrap}>
                    <TextInput
                      mode="outlined"
                      label="Password"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      secureTextEntry={secureEntry}
                      left={<TextInput.Icon icon="lock-outline" />}
                      right={
                        <TextInput.Icon
                          icon={secureEntry ? 'eye-outline' : 'eye-off-outline'}
                          onPress={() => setSecureEntry((p) => !p)}
                        />
                      }
                      error={!!error}
                    />
                    {error ? <HelperText type="error">{error.message}</HelperText> : null}
                  </View>
                )}
              />

              <Button
                mode="contained"
                loading={submitting}
                disabled={submitting}
                onPress={loginForm.handleSubmit(handleLogin)}
                style={styles.submitBtn}
                contentStyle={styles.submitBtnContent}
              >
                Sign In
              </Button>
            </>
          ) : (
            <>
              <Controller
                control={setupForm.control}
                name="name"
                render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
                  <View style={styles.fieldWrap}>
                    <TextInput
                      mode="outlined"
                      label="Your Name"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      error={!!error}
                    />
                    {error ? <HelperText type="error">{error.message}</HelperText> : null}
                  </View>
                )}
              />
              <Controller
                control={setupForm.control}
                name="phone"
                render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
                  <View style={styles.fieldWrap}>
                    <TextInput
                      mode="outlined"
                      label="Mobile Number"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      keyboardType="phone-pad"
                      error={!!error}
                    />
                    {error ? <HelperText type="error">{error.message}</HelperText> : null}
                  </View>
                )}
              />
              <Controller
                control={setupForm.control}
                name="password"
                render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
                  <View style={styles.fieldWrap}>
                    <TextInput
                      mode="outlined"
                      label="Create Password"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      secureTextEntry={secureEntry}
                      error={!!error}
                    />
                    {error ? <HelperText type="error">{error.message}</HelperText> : null}
                  </View>
                )}
              />
              <Button
                mode="contained"
                loading={submitting}
                disabled={submitting}
                onPress={setupForm.handleSubmit(handleSetup)}
                style={styles.submitBtn}
                contentStyle={styles.submitBtnContent}
              >
                Start Using App
              </Button>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  brandHeader: { alignItems: 'center', marginBottom: 24 },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    elevation: 4,
  },
  appTitle: { color: '#FFFFFF', fontWeight: '800', letterSpacing: -0.4 },
  businessName: { color: 'rgba(255,255,255,0.95)', fontWeight: '600', marginTop: 2 },
  businessMeta: { color: 'rgba(255,255,255,0.78)', marginTop: 2, textAlign: 'center' },
  card: { borderRadius: 22, borderWidth: 1, padding: 22, elevation: 4 },
  cardTitle: { fontWeight: '700', marginBottom: 4 },
  fieldWrap: { marginBottom: 10 },
  submitBtn: { marginTop: 8, borderRadius: 12 },
  submitBtnContent: { paddingVertical: 6 },
});
