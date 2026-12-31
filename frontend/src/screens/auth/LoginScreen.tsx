import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Button, HelperText, Text, TextInput } from 'react-native-paper';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useAppTheme } from '../../context/ThemeContext';
import { getApiErrorMessage } from '../../api/client';
import { APP_LOGO } from '../../components/AnimatedLoader';
import { ErrorBanner } from '../../components/ErrorBanner';
import { FadeSlideIn } from '../../components/FadeSlideIn';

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
      style={[styles.container, { backgroundColor: palette.primaryDark }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.bgOrbTop, { backgroundColor: palette.accent }]} />
      <View style={[styles.bgOrbBottom, { backgroundColor: palette.gold }]} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.innerWrap}>
          <FadeSlideIn delay={0} offsetY={-12}>
            <View style={styles.brandHeader}>
              <View style={[styles.logoCircle, { borderColor: palette.gold }]}>
                <Image source={APP_LOGO} style={styles.logoImg} resizeMode="cover" />
              </View>
              <Text variant="headlineLarge" style={styles.appTitle}>
                {appName}
              </Text>
              <Text style={[styles.businessName, { color: palette.goldLight }]}>
                {businessName.toUpperCase()}
              </Text>
              <Text variant="bodySmall" style={styles.businessMeta}>
                {businessAddress}
              </Text>
            </View>
          </FadeSlideIn>

          <FadeSlideIn delay={110} offsetY={20}>
            <View
              style={[
                styles.card,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.gold,
                  shadowColor: '#000000',
                },
              ]}
            >
              <Text variant="titleLarge" style={[styles.cardTitle, { color: palette.textPrimary }]}>
                {isSetup ? 'Create Owner Account' : 'Welcome Back'}
              </Text>
              <Text variant="bodyMedium" style={{ color: palette.textSecondary, marginBottom: 18 }}>
                {isSetup
                  ? 'Set up your owner login once to get started.'
                  : 'Sign in with your mobile number or email.'}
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
                    labelStyle={{ fontSize: 15.5, fontWeight: '800', letterSpacing: 0.3 }}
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
                    labelStyle={{ fontSize: 15.5, fontWeight: '800', letterSpacing: 0.3 }}
                  >
                    Start Using App
                  </Button>
                </>
              )}
            </View>
          </FadeSlideIn>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, position: 'relative', overflow: 'hidden' },
  bgOrbTop: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    top: -90,
    right: -80,
    opacity: 0.14,
  },
  bgOrbBottom: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    bottom: -80,
    left: -70,
    opacity: 0.08,
  },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  innerWrap: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  brandHeader: { alignItems: 'center', marginBottom: 26 },
  logoCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2.5,
    backgroundColor: '#121212',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    elevation: 6,
  },
  logoImg: { width: '100%', height: '100%' },
  appTitle: { color: '#FFFFFF', fontSize: 34, fontWeight: '800', letterSpacing: -0.5 },
  businessName: { fontSize: 13.5, fontWeight: '800', letterSpacing: 2.2, marginTop: 4 },
  businessMeta: { color: 'rgba(255,255,255,0.72)', marginTop: 4, textAlign: 'center' },
  card: {
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 24,
    elevation: 8,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
  },
  cardTitle: { fontSize: 22, fontWeight: '800', marginBottom: 4, letterSpacing: -0.3 },
  fieldWrap: { marginBottom: 10 },
  submitBtn: { marginTop: 10, borderRadius: 14 },
  submitBtnContent: { paddingVertical: 8 },
});
