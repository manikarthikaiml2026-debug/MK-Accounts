import React, { useCallback, useRef, useState } from 'react';
import { Animated, Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Dialog, IconButton, Portal, SegmentedButtons, Snackbar, Text, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { authApi } from '../../api/authApi';
import { getApiErrorMessage } from '../../api/client';
import { APP_LOGO } from '../../components/AnimatedLoader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FadeSlideIn } from '../../components/FadeSlideIn';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import type { UserRole } from '../../types/api';
import { offlineQueue } from '../../utils/offlineQueue';
import { customersApi } from '../../api/customersApi';
import { customerCache } from '../../utils/storage';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

interface MenuCardProps {
  title: string;
  subtitle: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  primary?: boolean;
  delay: number;
  onPress: () => void;
}

const MenuCard: React.FC<MenuCardProps> = ({
  title,
  subtitle,
  icon,
  primary,
  delay,
  onPress,
}) => {
  const { palette } = useAppTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      friction: 6,
      tension: 180,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  return (
    <FadeSlideIn delay={delay} offsetY={18}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <Pressable
          onPress={onPress}
          onPressIn={() => animateTo(0.975)}
          onPressOut={() => animateTo(1)}
          android_ripple={{ color: primary ? 'rgba(255,255,255,0.16)' : palette.surfaceVariant }}
          style={[
            styles.menuCard,
            {
              backgroundColor: primary ? palette.primary : palette.surface,
              borderColor: primary ? palette.gold : palette.cardBorder,
              borderWidth: primary ? 1.5 : 1,
              shadowColor: palette.shadow,
            },
          ]}
        >
          <View
            style={[
              styles.iconBox,
              {
                backgroundColor: primary ? 'rgba(197, 155, 59, 0.22)' : palette.goldSoft,
                borderColor: primary ? 'rgba(227, 197, 114, 0.45)' : 'rgba(197, 155, 59, 0.28)',
              },
            ]}
          >
            <MaterialCommunityIcons
              name={icon}
              size={29}
              color={primary ? palette.goldLight : palette.gold}
            />
          </View>
          <View style={styles.menuText}>
            <Text
              variant="titleMedium"
              style={[styles.menuTitle, { color: primary ? '#FFFFFF' : palette.textPrimary }]}
            >
              {title}
            </Text>
            <Text
              variant="bodySmall"
              numberOfLines={2}
              style={{
                color: primary ? 'rgba(255,255,255,0.82)' : palette.textSecondary,
                marginTop: 3,
                fontSize: 13,
                lineHeight: 18,
              }}
            >
              {subtitle}
            </Text>
          </View>
          <View
            style={[
              styles.arrowCircle,
              {
                backgroundColor: primary ? 'rgba(255,255,255,0.12)' : palette.surfaceVariant,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={primary ? palette.goldLight : palette.primary}
            />
          </View>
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

  useFocusEffect(
    useCallback(() => {
      offlineQueue.list().then((items) => setQueuedCount(items.length)).catch(() => {});
      // Warm up customer cache only when stale (prevents duplicate API requests)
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

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.primaryDark }]}>
      {/* Royal Navy Header with Champagne Gold Crest & Trim */}
      <View style={[styles.header, { backgroundColor: palette.primaryDark }]}>
        <View style={styles.brandRow}>
          <View style={[styles.crest, { borderColor: palette.gold }]}>
            <Image source={APP_LOGO} style={styles.crestImg} resizeMode="cover" />
          </View>
          <View style={styles.headerLeft}>
            <Text variant="headlineMedium" style={styles.headerAppName}>
              {appName}
            </Text>
            <Text style={[styles.headerSubtitle, { color: palette.goldLight }]}>
              {businessName.toUpperCase()}
            </Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          {isAdmin ? (
            <IconButton
              icon="account-plus-outline"
              iconColor={palette.goldLight}
              size={22}
              onPress={() => {
                setNewUserError('');
                setAddUserVisible(true);
              }}
            />
          ) : null}
          <IconButton
            icon={isDark ? 'weather-sunny' : 'weather-night'}
            iconColor={palette.goldLight}
            size={23}
            onPress={() => void toggleTheme()}
          />
          <IconButton
            icon="logout"
            iconColor="rgba(255,255,255,0.88)"
            size={22}
            onPress={() => setLogoutDialogVisible(true)}
          />
        </View>
      </View>

      {/* Subtle teal + gold dual royal trim */}
      <View style={[styles.tealTrim, { backgroundColor: palette.accent }]} />
      <View style={[styles.goldTrim, { backgroundColor: palette.gold }]} />

      <ScrollView
        style={[styles.body, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.scrollContent}
      >
        {queuedCount > 0 ? (
          <View
            style={[
              styles.syncBanner,
              { backgroundColor: palette.warningSoft, borderColor: palette.warning },
            ]}
          >
            <Text variant="bodySmall" style={{ flex: 1, color: palette.warning, fontWeight: '600' }}>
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

        <FadeSlideIn delay={30} offsetY={10}>
          <View style={styles.welcomeRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: palette.gold }]}>
                {user?.name ? `WELCOME, ${user.name.toUpperCase()}` : 'ACCOUNTS DASHBOARD'}
              </Text>
              <Text variant="headlineSmall" style={[styles.heading, { color: palette.textPrimary }]}>
                Dashboard
              </Text>
            </View>
            <View
              style={[
                styles.roleBadge,
                {
                  backgroundColor: palette.goldSoft,
                  borderColor: 'rgba(197, 155, 59, 0.45)',
                },
              ]}
            >
              <Text style={{ fontSize: 10.5, fontWeight: '800', color: palette.primaryDark, letterSpacing: 0.8 }}>
                {isAdmin ? 'ADMIN' : 'STAFF'}
              </Text>
            </View>
          </View>
        </FadeSlideIn>

        <MenuCard
          title="Create New Tuple"
          subtitle="New bill entry, weight calculation, expenses & PDF"
          icon="file-plus-outline"
          primary
          delay={80}
          onPress={() => navigation.navigate('BillEntry', {})}
        />

        <MenuCard
          title="Bill History"
          subtitle="View, edit, print or share previous bills"
          icon="history"
          delay={130}
          onPress={() => navigation.navigate('BillHistory')}
        />

        <MenuCard
          title="Customer Accounts"
          subtitle="Outstanding balances, payments & transaction history"
          icon="account-group-outline"
          delay={180}
          onPress={() => navigation.navigate('Customers')}
        />

        <MenuCard
          title="Expenses"
          subtitle="Track bill expenses & category breakdown"
          icon="cash-minus"
          delay={230}
          onPress={() => navigation.navigate('ExpensesOverview')}
        />
      </ScrollView>

      <Portal>
        <Dialog visible={addUserVisible} onDismiss={() => setAddUserVisible(false)}>
          <Dialog.Title>Add Client / Staff Login</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodySmall" style={{ color: palette.textSecondary, marginBottom: 10 }}>
              Create an email & password to share with your client or staff.
            </Text>
            <TextInput
              mode="outlined"
              dense
              label="Name *"
              value={newName}
              onChangeText={setNewName}
              style={{ marginBottom: 8 }}
            />
            <TextInput
              mode="outlined"
              dense
              label="Email ID"
              value={newEmail}
              onChangeText={setNewEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              style={{ marginBottom: 8 }}
            />
            <TextInput
              mode="outlined"
              dense
              label="Mobile (Optional)"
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  crest: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    backgroundColor: '#121212',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },
  crestImg: { width: '100%', height: '100%' },
  headerLeft: { flex: 1 },
  headerAppName: { color: '#FFFFFF', fontSize: 25, fontWeight: '800', letterSpacing: -0.4 },
  headerSubtitle: { fontSize: 11.5, fontWeight: '700', letterSpacing: 1.4, marginTop: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  tealTrim: { height: 2, width: '100%', opacity: 0.85 },
  goldTrim: { height: 2.5, width: '100%', opacity: 0.95 },
  body: { flex: 1 },
  scrollContent: { padding: 20, paddingTop: 22, paddingBottom: 38, maxWidth: 680, width: '100%', alignSelf: 'center' },
  welcomeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  eyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.5, marginBottom: 2 },
  heading: { fontWeight: '800', fontSize: 23, letterSpacing: -0.3 },
  roleBadge: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    paddingVertical: 17,
    paddingHorizontal: 16,
    marginBottom: 13,
    elevation: 2,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 15,
  },
  menuText: { flex: 1 },
  menuTitle: { fontSize: 17.5, fontWeight: '800', letterSpacing: -0.2 },
  arrowCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
  },
});
