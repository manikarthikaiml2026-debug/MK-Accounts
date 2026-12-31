import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { UserRole } from '../../types/api';
import { offlineQueue } from '../../utils/offlineQueue';
import { customerCache } from '../../utils/storage';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

interface BentoCardProps {
  title: string;
  subtitle: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  accentColor: string;
  accentSoft: string;
  delay: number;
  compact?: boolean;
  onPress: () => void;
}

const BentoCard: React.FC<BentoCardProps> = ({
  title,
  subtitle,
  icon,
  accentColor,
  accentSoft,
  delay,
  compact,
  onPress,
}) => {
  const { palette } = useAppTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      friction: 6,
      tension: 200,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  return (
    <FadeSlideIn delay={delay} offsetY={16} style={compact ? styles.bentoHalf : undefined}>
      <Animated.View style={{ transform: [{ scale }], flex: compact ? 1 : undefined }}>
        <Pressable
          onPress={onPress}
          onPressIn={() => animateTo(0.968)}
          onPressOut={() => animateTo(1)}
          android_ripple={{ color: palette.surfaceVariant }}
          style={[
            compact ? styles.compactCard : styles.wideCard,
            {
              backgroundColor: palette.surface,
              borderColor: palette.cardBorder,
              shadowColor: palette.shadow,
            },
          ]}
        >
          <View style={compact ? styles.compactTop : styles.wideLeft}>
            <View
              style={[
                styles.bentoIconBox,
                {
                  backgroundColor: accentSoft,
                  borderColor: `${accentColor}35`,
                },
              ]}
            >
              <MaterialCommunityIcons name={icon} size={25} color={accentColor} />
            </View>
            {compact ? (
              <View style={[styles.miniArrow, { backgroundColor: palette.surfaceVariant }]}>
                <MaterialCommunityIcons name="arrow-top-right" size={16} color={palette.primary} />
              </View>
            ) : null}
          </View>

          <View style={compact ? undefined : { flex: 1, marginLeft: 14 }}>
            <Text
              variant="titleMedium"
              style={{
                color: palette.textPrimary,
                fontWeight: '700',
                fontSize: 17,
                letterSpacing: 0.1,
                fontFamily: Platform.select({
                  web: 'Georgia, "Times New Roman", serif',
                  ios: 'Georgia',
                  android: 'serif',
                  default: 'serif',
                }),
              }}
            >
              {title}
            </Text>
            <Text
              variant="bodySmall"
              numberOfLines={2}
              style={{
                color: palette.textSecondary,
                marginTop: 3,
                fontSize: 12.5,
                lineHeight: 17.5,
              }}
            >
              {subtitle}
            </Text>
          </View>

          {!compact ? (
            <View style={[styles.miniArrow, { backgroundColor: palette.surfaceVariant, marginLeft: 10 }]}>
              <MaterialCommunityIcons name="chevron-right" size={20} color={palette.primary} />
            </View>
          ) : null}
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

  // Add Client / Staff Login Dialog (admin only)
  const [addUserVisible, setAddUserVisible] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('staff');
  const [newUserError, setNewUserError] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);

  // Subtle living animations (logo halo + online sync dot + hero card press + sheen sweep)
  const haloAnim = useRef(new Animated.Value(0)).current;
  const heroScale = useRef(new Animated.Value(1)).current;
  const sheenAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(haloAnim, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(haloAnim, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    const sheenLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1400),
        Animated.timing(sheenAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(sheenAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.delay(2400),
      ])
    );
    loop.start();
    sheenLoop.start();
    return () => {
      loop.stop();
      sheenLoop.stop();
    };
  }, [haloAnim, sheenAnim]);

  const logoScale = haloAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });
  const dotOpacity = haloAnim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  const sheenTranslate = sheenAnim.interpolate({ inputRange: [0, 1], outputRange: [-220, 520] });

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

  const animateHero = (toValue: number) => {
    Animated.spring(heroScale, {
      toValue,
      friction: 6,
      tension: 190,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.primaryDark }]}>
      {/* Royal Midnight Hero Header with Layered Glow Orbs */}
      <View style={[styles.heroHeader, { backgroundColor: palette.primaryDark }]}>
        <View style={[styles.orbOne, { backgroundColor: palette.accent }]} />
        <View style={[styles.orbTwo, { backgroundColor: palette.gold }]} />

        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <Animated.View
              style={[
                styles.crestOuter,
                { borderColor: palette.gold, transform: [{ scale: logoScale }] },
              ]}
            >
              <Image source={APP_LOGO} style={styles.crestImg} resizeMode="cover" />
            </Animated.View>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerAppName} numberOfLines={1}>
                {appName}
              </Text>
              <Text style={[styles.headerSubtitle, { color: palette.goldLight }]}>
                {businessName.toUpperCase()}
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            {isAdmin ? (
              <View style={styles.glassIconBtn}>
                <IconButton
                  icon="account-plus-outline"
                  iconColor={palette.goldLight}
                  size={20}
                  style={{ margin: 0 }}
                  onPress={() => {
                    setNewUserError('');
                    setAddUserVisible(true);
                  }}
                />
              </View>
            ) : null}
            <View style={styles.glassIconBtn}>
              <IconButton
                icon={isDark ? 'weather-sunny' : 'weather-night'}
                iconColor={palette.goldLight}
                size={20}
                style={{ margin: 0 }}
                onPress={() => void toggleTheme()}
              />
            </View>
            <View style={styles.glassIconBtn}>
              <IconButton
                icon="logout"
                iconColor="rgba(255,255,255,0.9)"
                size={19}
                style={{ margin: 0 }}
                onPress={() => setLogoutDialogVisible(true)}
              />
            </View>
          </View>
        </View>

        {/* Welcome Greeting Strip */}
        <View style={styles.greetingBar}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.welcomeLabel} numberOfLines={1}>
              <Text style={styles.welcomePrefix}>Welcome back, </Text>
              <Text style={[styles.welcomeName, { color: palette.goldLight }]}>
                {user?.name || 'Aparna Sea Foods'}
              </Text>
            </Text>
          </View>
          <View style={[styles.rolePill, { borderColor: 'rgba(235, 208, 133, 0.45)' }]}>
            <Text style={[styles.rolePillText, { color: palette.goldLight }]}>
              {isAdmin ? 'ADMIN' : 'STAFF'}
            </Text>
          </View>
        </View>
      </View>

      {/* Dual Ocean-Teal & Champagne-Gold Trim */}
      <View style={[styles.tealTrim, { backgroundColor: palette.accent }]} />
      <View style={[styles.goldTrim, { backgroundColor: palette.gold }]} />

      <ScrollView
        style={[styles.body, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {queuedCount > 0 ? (
          <View
            style={[
              styles.syncBanner,
              { backgroundColor: palette.warningSoft, borderColor: palette.warning },
            ]}
          >
            <Text variant="bodySmall" style={{ flex: 1, color: palette.warning, fontWeight: '700' }}>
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

        {/* Featured Hero Action: Create New Tuple */}
        <FadeSlideIn delay={40} offsetY={16}>
          <Animated.View style={{ transform: [{ scale: heroScale }] }}>
            <Pressable
              onPress={() => navigation.navigate('BillEntry', {})}
              onPressIn={() => animateHero(0.972)}
              onPressOut={() => animateHero(1)}
              android_ripple={{ color: 'rgba(255,255,255,0.16)' }}
              style={[
                styles.heroActionCard,
                {
                  backgroundColor: palette.success,
                  borderColor: palette.gold,
                  shadowColor: palette.shadow,
                },
              ]}
            >
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.heroSheen,
                  { transform: [{ translateX: sheenTranslate }, { rotate: '22deg' }] },
                ]}
              />
              <View style={[styles.heroDecorCircle, { backgroundColor: palette.goldLight }]} />
              <View style={styles.heroCardTop}>
                <View style={[styles.heroIconWrap, { borderColor: 'rgba(247, 212, 105, 0.55)' }]}>
                  <MaterialCommunityIcons name="file-plus-outline" size={28} color={palette.goldLight} />
                </View>
                <View style={[styles.heroBadge, { backgroundColor: palette.goldLight }]}>
                  <Text style={styles.heroBadgeText}>NEW ENTRY</Text>
                  <MaterialCommunityIcons name="arrow-right" size={14} color="#081F3A" />
                </View>
              </View>

              <Text style={styles.heroActionTitle}>Create New Tuple</Text>
              <Text style={styles.heroActionSub}>
                Enter particulars, calculate weights & rates, add expenses, farmer cutting & share PDF
              </Text>
            </Pressable>
          </Animated.View>
        </FadeSlideIn>

        {/* 2-Column Bento Row: Bill History + Customer Accounts */}
        <View style={styles.bentoRow}>
          <BentoCard
            compact
            title="Bill History"
            subtitle="Search, view, delete & share bills"
            icon="history"
            accentColor={palette.accent}
            accentSoft={palette.infoSoft}
            delay={120}
            onPress={() => navigation.navigate('BillHistory')}
          />
          <View style={{ width: 12 }} />
          <BentoCard
            compact
            title="Customer Accounts"
            subtitle="Balances, payments & history"
            icon="account-group-outline"
            accentColor={palette.gold}
            accentSoft={palette.goldSoft}
            delay={180}
            onPress={() => navigation.navigate('Customers')}
          />
        </View>

        {/* 2-Column Bento Row: Expenses + Log History */}
        <View style={styles.bentoRow}>
          <BentoCard
            compact
            title="Expenses"
            subtitle="Ice, packing, gumasta & vehicle"
            icon="cash-minus"
            accentColor={palette.warning}
            accentSoft={palette.warningSoft}
            delay={240}
            onPress={() => navigation.navigate('ExpensesOverview')}
          />
          <View style={{ width: 12 }} />
          <BentoCard
            compact
            title="Log History"
            subtitle="Track who made every change"
            icon="clipboard-text-clock-outline"
            accentColor={palette.primary}
            accentSoft={palette.surfaceVariant}
            delay={290}
            onPress={() => navigation.navigate('LogHistory')}
          />
        </View>

        {/* Subtle Live Status Footer */}
        <FadeSlideIn delay={310} offsetY={10}>
          <View
            style={[
              styles.statusPill,
              { backgroundColor: palette.surface, borderColor: palette.cardBorder },
            ]}
          >
            <Animated.View
              style={[
                styles.statusDot,
                { backgroundColor: palette.success, opacity: dotOpacity },
              ]}
            />
            <Text style={{ fontSize: 11.5, color: palette.textSecondary, fontWeight: '600' }}>
              Cloud Synced · {businessName} · GSTIN 37AQFPM9201L1ZK
            </Text>
          </View>
        </FadeSlideIn>
      </ScrollView>

      <Portal>
        <Dialog visible={addUserVisible} onDismiss={() => setAddUserVisible(false)}>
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
  heroHeader: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  orbOne: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    right: -45,
    top: -65,
    opacity: 0.16,
  },
  orbTwo: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    left: -35,
    bottom: -45,
    opacity: 0.1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 8 },
  crestOuter: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2,
    backgroundColor: '#141414',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    elevation: 4,
  },
  crestImg: { width: '100%', height: '100%' },
  headerAppName: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.1,
    fontFamily: Platform.select({
      web: 'Georgia, "Times New Roman", serif',
      ios: 'Georgia',
      android: 'serif',
      default: 'serif',
    }),
  },
  headerSubtitle: { fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2, marginTop: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  glassIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  welcomeLabel: {
    fontSize: 16,
    letterSpacing: 0.2,
  },
  welcomePrefix: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 14.5,
    fontWeight: '500',
  },
  welcomeName: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.2,
    fontFamily: Platform.select({
      web: 'Georgia, "Times New Roman", serif',
      ios: 'Georgia',
      android: 'serif',
      default: 'serif',
    }),
  },
  rolePill: {
    borderWidth: 1,
    backgroundColor: 'rgba(200, 157, 60, 0.14)',
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  rolePillText: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  tealTrim: { height: 2, width: '100%', opacity: 0.9 },
  goldTrim: { height: 2.5, width: '100%' },
  body: { flex: 1 },
  scrollContent: { padding: 18, paddingTop: 18, paddingBottom: 34, maxWidth: 680, width: '100%', alignSelf: 'center' },
  heroActionCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 20,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
    elevation: 5,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
  },
  heroSheen: {
    position: 'absolute',
    top: -40,
    bottom: -40,
    width: 72,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  heroDecorCircle: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    right: -38,
    bottom: -48,
    opacity: 0.18,
  },
  heroCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  heroIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(200, 157, 60, 0.18)',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  heroBadgeText: {
    color: '#051626',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  heroActionTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.1,
    fontFamily: Platform.select({
      web: 'Georgia, "Times New Roman", serif',
      ios: 'Georgia',
      android: 'serif',
      default: 'serif',
    }),
  },
  heroActionSub: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  bentoRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginBottom: 12,
  },
  bentoHalf: {
    flex: 1,
  },
  compactCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    justifyContent: 'space-between',
    minHeight: 136,
    elevation: 2,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  compactTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  wideCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  wideLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bentoIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniArrow: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 14,
    marginTop: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
});
