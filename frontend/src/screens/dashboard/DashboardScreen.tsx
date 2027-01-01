import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Dialog, IconButton, Portal, SegmentedButtons, Snackbar, Text, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { authApi } from '../../api/authApi';
import { getApiErrorMessage } from '../../api/client';
import { customersApi } from '../../api/customersApi';
import { APP_LOGO } from '../../components/AnimatedLoader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FadeSlideIn } from '../../components/FadeSlideIn';
import { OceanRibbon } from '../../components/OceanRibbon';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useAppTheme } from '../../context/ThemeContext';
import { FONT } from '../../theme/theme';
import type { RootStackParamList } from '../../navigation/types';
import type { UserRole } from '../../types/api';
import { offlineQueue } from '../../utils/offlineQueue';
import { customerCache } from '../../utils/storage';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

interface MenuRowProps {
  title: string;
  subtitle: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  iconColor: string;
  iconBg: string;
  isLast?: boolean;
  delay: number;
  onPress: () => void;
}

const MenuRow: React.FC<MenuRowProps> = ({
  title,
  subtitle,
  icon,
  iconColor,
  iconBg,
  isLast,
  delay,
  onPress,
}) => {
  const { palette } = useAppTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      friction: 8,
      tension: 240,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  return (
    <FadeSlideIn delay={delay} offsetY={10} scaleFrom={0.99} style={{ flex: 1 }}>
      <Animated.View style={{ flex: 1, transform: [{ scale }] }}>
        <Pressable
          onPress={onPress}
          onPressIn={() => animateTo(0.985)}
          onPressOut={() => animateTo(1)}
          android_ripple={{ color: `${iconColor}14` }}
          style={({ pressed }) => [
            styles.menuRow,
            !isLast && { borderBottomWidth: 1, borderBottomColor: palette.cardBorder },
            pressed && { backgroundColor: palette.surfaceVariant },
          ]}
        >
          <View style={[styles.rowIcon, { backgroundColor: iconBg }]}>
            <MaterialCommunityIcons name={icon} size={21} color={iconColor} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>{title}</Text>
            <Text style={[styles.rowSubtitle, { color: palette.textSecondary }]} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={palette.textSecondary} />
        </Pressable>
      </Animated.View>
    </FadeSlideIn>
  );
};

export const DashboardScreen: React.FC<Props> = ({ navigation }) => {
  const { user, signOut } = useAuth();
  const { appName, businessName } = useSettings();
  const { palette, isDark, toggleTheme } = useAppTheme();
  const isAdmin = user?.role === 'admin';

  const [queuedCount, setQueuedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [snackMsg, setSnackMsg] = useState('');
  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);

  // Add Staff / Client Login Dialog (admin only)
  const [addUserVisible, setAddUserVisible] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('staff');
  const [newUserError, setNewUserError] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);

  const ctaScale = useRef(new Animated.Value(1)).current;
  const sheenAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const entranceLogo = useRef(new Animated.Value(0.84)).current;

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    Animated.spring(entranceLogo, {
      toValue: 1,
      friction: 6,
      tension: 120,
      useNativeDriver: useNative,
    }).start();

    const sheenLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1400),
        Animated.timing(sheenAnim, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
        Animated.timing(sheenAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: useNative,
        }),
        Animated.delay(2400),
      ])
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 2000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 2000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ])
    );
    sheenLoop.start();
    pulseLoop.start();
    return () => {
      sheenLoop.stop();
      pulseLoop.stop();
    };
  }, [sheenAnim, pulseAnim, entranceLogo]);

  const sheenTranslate = sheenAnim.interpolate({ inputRange: [0, 1], outputRange: [-180, 520] });
  const ctaPulse = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.016] });
  const ctaIconScale = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const logoBreath = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] });

  useFocusEffect(
    useCallback(() => {
      offlineQueue.list().then((items) => setQueuedCount(items.length)).catch(() => {});
      if (!customerCache.isFresh()) {
        customersApi
          .list()
          .then((list) => customerCache.set(list))
          .catch(() => {});
      }
    }, [])
  );

  const handleSyncOffline = async () => {
    setSyncing(true);
    try {
      const res = await offlineQueue.syncAll();
      setQueuedCount(res.failed);
      setSnackMsg(
        res.failed > 0
          ? `Synced ${res.synced} bill(s). ${res.failed} still pending.`
          : `All ${res.synced} offline bill(s) synced!`
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateClientLogin = async () => {
    setNewUserError('');
    if (!newName.trim()) {
      setNewUserError('Please enter a name.');
      return;
    }
    if (!newEmail.trim() && !newPhone.trim()) {
      setNewUserError('Enter an email ID or mobile number.');
      return;
    }
    if (newPassword.length < 6) {
      setNewUserError('Password must be at least 6 characters.');
      return;
    }
    setCreatingUser(true);
    try {
      await authApi.register({
        name: newName.trim(),
        email: newEmail.trim() || undefined,
        phone: newPhone.trim() || undefined,
        password: newPassword,
        role: newRole,
      });
      const loginId = newEmail.trim() || newPhone.trim();
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      setAddUserVisible(false);
      setSnackMsg(`Login created! Share "${loginId}" and password with your client.`);
    } catch (err) {
      setNewUserError(getApiErrorMessage(err));
    } finally {
      setCreatingUser(false);
    }
  };

  const animateCta = (toValue: number) => {
    Animated.spring(ctaScale, {
      toValue,
      friction: 7,
      tension: 220,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.primaryDark }]} edges={['top']}>
      {/* Sleek Navy Header with Prominent Medallion Logo */}
      <View style={[styles.topBar, { backgroundColor: palette.primaryDark }]}>
        <View style={styles.brandRow}>
          <Animated.View
            style={[
              styles.logoMedallion,
              {
                borderColor: palette.goldLight,
                transform: [{ scale: Animated.multiply(entranceLogo, logoBreath) }],
              },
            ]}
          >
            <View style={styles.logoFrame}>
              <Image source={APP_LOGO} style={styles.logoImg} resizeMode="contain" />
            </View>
          </Animated.View>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <Text style={styles.brandTitle} numberOfLines={1}>
              {appName}
            </Text>
            <Text style={[styles.brandWelcome, { color: palette.goldLight }]} numberOfLines={1}>
              Welcome back, {user?.name || businessName}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          {isAdmin ? (
            <IconButton
              icon="account-plus-outline"
              iconColor={palette.goldLight}
              size={20}
              style={styles.iconBtn}
              onPress={() => {
                setNewUserError('');
                setAddUserVisible(true);
              }}
            />
          ) : null}
          <IconButton
            icon={isDark ? 'weather-sunny' : 'weather-night'}
            iconColor="#FFFFFF"
            size={20}
            style={styles.iconBtn}
            onPress={() => void toggleTheme()}
          />
          <IconButton
            icon="logout"
            iconColor="rgba(255,255,255,0.85)"
            size={19}
            style={styles.iconBtn}
            onPress={() => setLogoutDialogVisible(true)}
          />
        </View>
      </View>

      <View style={[styles.body, { backgroundColor: palette.background }]}>
        <View style={styles.fullScreenContent}>
          {queuedCount > 0 ? (
            <View
              style={[
                styles.syncBanner,
                { backgroundColor: palette.warningSoft, borderColor: palette.warning },
              ]}
            >
              <Text variant="bodySmall" style={{ flex: 1, color: palette.warning, fontFamily: FONT.bold }}>
                {queuedCount} saved offline bill(s) waiting to upload
              </Text>
              <Button
                mode="contained"
                compact
                loading={syncing}
                buttonColor={palette.warning}
                onPress={() => void handleSyncOffline()}
              >
                Sync
              </Button>
            </View>
          ) : null}

          {/* Larger Animated Primary CTA Card */}
          <FadeSlideIn delay={30} offsetY={14} scaleFrom={0.97} style={{ flex: 1.15, minHeight: 112 }}>
            <Animated.View style={{ flex: 1, transform: [{ scale: Animated.multiply(ctaScale, ctaPulse) }] }}>
              <Pressable
                onPress={() => navigation.navigate('BillEntry', {})}
                onPressIn={() => animateCta(0.975)}
                onPressOut={() => animateCta(1)}
                android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
                style={[
                  styles.primaryCta,
                  { backgroundColor: palette.success, shadowColor: palette.shadow },
                ]}
              >
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.ctaSheen,
                    { transform: [{ translateX: sheenTranslate }, { rotate: '20deg' }] },
                  ]}
                />
                <View style={styles.ctaTopRow}>
                  <Animated.View style={[styles.ctaIconWrap, { transform: [{ scale: ctaIconScale }] }]}>
                    <MaterialCommunityIcons name="plus" size={26} color="#FFFFFF" />
                  </Animated.View>
                  <View style={styles.ctaPill}>
                    <Text style={styles.ctaPillText}>NEW BILL</Text>
                    <MaterialCommunityIcons name="arrow-right" size={14} color="#081F3A" />
                  </View>
                </View>
                <View>
                  <Text style={styles.ctaTitle}>Create New Tuple</Text>
                  <Text style={styles.ctaSub}>
                    Enter particulars, calculate weights & rates, expenses & PDF
                  </Text>
                </View>
              </Pressable>
            </Animated.View>
          </FadeSlideIn>

          {/* Single Clean White Card (Stretched Down to Bottom Water Line) */}
          <FadeSlideIn delay={90} offsetY={12} scaleFrom={0.99} style={{ flex: 2.9, minHeight: 280 }}>
            <View
              style={[
                styles.menuCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.cardBorder,
                  shadowColor: palette.shadow,
                },
              ]}
            >
              <View style={[styles.cardHeader, { borderBottomColor: palette.cardBorder }]}>
                <Text style={[styles.cardHeaderLabel, { color: palette.textSecondary }]}>
                  ACCOUNTS & RECORDS
                </Text>
                <View style={[styles.roleTag, { backgroundColor: palette.surfaceVariant }]}>
                  <Text style={[styles.roleTagText, { color: palette.primary }]}>
                    {isAdmin ? 'ADMIN' : 'STAFF'}
                  </Text>
                </View>
              </View>

              <View style={styles.menuRowsWrap}>
                <MenuRow
                  title="Bill History"
                  subtitle="Search, view, delete & share bills"
                  icon="history"
                  iconColor={palette.accent}
                  iconBg={palette.infoSoft}
                  delay={120}
                  onPress={() => navigation.navigate('BillHistory')}
                />
                <MenuRow
                  title="Customer Accounts"
                  subtitle="Balances, payments & transaction history"
                  icon="account-group-outline"
                  iconColor={palette.primary}
                  iconBg={palette.surfaceVariant}
                  delay={155}
                  onPress={() => navigation.navigate('Customers')}
                />
                <MenuRow
                  title="Expenses"
                  subtitle="Ice, packing boys, gumasta & vehicle"
                  icon="cash-minus"
                  iconColor={palette.warning}
                  iconBg={palette.warningSoft}
                  delay={190}
                  onPress={() => navigation.navigate('ExpensesOverview')}
                />
                <MenuRow
                  title="Log History"
                  subtitle="Track who created or edited records"
                  icon="clipboard-text-clock-outline"
                  iconColor={palette.success}
                  iconBg={palette.successSoft}
                  delay={225}
                  isLast
                  onPress={() => navigation.navigate('LogHistory')}
                />
              </View>
            </View>
          </FadeSlideIn>

          {/* Full-Screen Marine Wave & Jumping Fish Stage */}
          {/* Realistic Slim Ocean-Wave Ribbon with Leaping Fish & Prawn */}
          <OceanRibbon />
        </View>
      </View>

      <Portal>
        <Dialog
          visible={addUserVisible}
          onDismiss={() => setAddUserVisible(false)}
          style={{
            borderRadius: 16,
            backgroundColor: palette.surface,
            borderWidth: 1,
            borderColor: palette.cardBorder,
            maxWidth: 440,
            width: '92%',
            alignSelf: 'center',
          }}
        >
          <Dialog.Title>Add Staff / Client Login</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 10 }}>
              Add username, mobile number & password. All bills and edits made by this user will be recorded in Log History.
            </Text>
            <TextInput
              mode="outlined"
              dense
              label="Username / Full Name *"
              value={newName}
              onChangeText={setNewName}
              style={{ marginBottom: 8 }}
            />
            <TextInput
              mode="outlined"
              dense
              label="Mobile Number *"
              value={newPhone}
              onChangeText={setNewPhone}
              keyboardType="phone-pad"
              style={{ marginBottom: 8 }}
            />
            <TextInput
              mode="outlined"
              dense
              label="Password * (min 6 chars)"
              value={newPassword}
              onChangeText={setNewPassword}
              autoCapitalize="none"
              style={{ marginBottom: 8 }}
            />
            <TextInput
              mode="outlined"
              dense
              label="Email ID (Optional)"
              value={newEmail}
              onChangeText={setNewEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              style={{ marginBottom: 10 }}
            />
            <SegmentedButtons
              value={newRole}
              onValueChange={(v) => setNewRole(v as UserRole)}
              density="small"
              buttons={[
                { value: 'staff', label: 'Staff / Client' },
                { value: 'admin', label: 'Admin' },
              ]}
            />
            {newUserError ? (
              <Text variant="bodySmall" style={{ color: palette.danger, marginTop: 8 }}>
                {newUserError}
              </Text>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setAddUserVisible(false)}>Cancel</Button>
            <Button
              mode="contained"
              loading={creatingUser}
              disabled={creatingUser}
              onPress={() => void handleCreateClientLogin()}
            >
              Create Login
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <ConfirmDialog
        visible={logoutDialogVisible}
        title="Sign Out"
        message={`Do you want to sign out of ${appName}?`}
        confirmLabel="Sign Out"
        destructive
        onCancel={() => setLogoutDialogVisible(false)}
        onConfirm={() => {
          setLogoutDialogVisible(false);
          void signOut();
        }}
      />

      <Snackbar visible={!!snackMsg} onDismiss={() => setSnackMsg('')} duration={2800}>
        {snackMsg}
      </Snackbar>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 6,
  },
  logoMedallion: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 1.5,
    padding: 2,
    marginRight: 12,
    backgroundColor: 'rgba(247, 212, 105, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoFrame: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: { width: '100%', height: '100%' },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontFamily: FONT.display,
    letterSpacing: 0.2,
  },
  brandWelcome: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    marginTop: 3,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  iconBtn: {
    margin: 0,
  },
  body: { flex: 1 },
  fullScreenContent: {
    flex: 1,
    padding: 14,
    gap: 12,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  primaryCta: {
    flex: 1,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 14,
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
    elevation: 3,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
  },
  ctaSheen: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 72,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  ctaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ctaIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F7D469',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  ctaPillText: {
    color: '#081F3A',
    fontSize: 10,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.7,
  },
  ctaTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontFamily: FONT.display,
    letterSpacing: 0.2,
  },
  ctaSub: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12.5,
    fontFamily: FONT.medium,
    marginTop: 2,
  },
  menuCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  menuRowsWrap: {
    flex: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  cardHeaderLabel: {
    fontSize: 11,
    fontFamily: FONT.bold,
    letterSpacing: 0.9,
  },
  roleTag: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  roleTagText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.6,
  },
  menuRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 13,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 15.5,
    fontFamily: FONT.bold,
  },
  rowSubtitle: {
    fontSize: 12.5,
    fontFamily: FONT.regular,
    marginTop: 1,
  },
});
