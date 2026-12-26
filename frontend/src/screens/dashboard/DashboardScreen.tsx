import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, IconButton, Snackbar, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useAppTheme } from '../../context/ThemeContext';
import type { RootStackParamList } from '../../navigation/types';
import { offlineQueue } from '../../utils/offlineQueue';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

interface MenuCardProps {
  title: string;
  subtitle: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  primary?: boolean;
  onPress: () => void;
}

const MenuCard: React.FC<MenuCardProps> = ({ title, subtitle, icon, primary, onPress }) => {
  const { palette } = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: palette.surfaceVariant }}
      style={({ pressed }) => [
        styles.menuCard,
        {
          backgroundColor: primary ? palette.primary : palette.surface,
          borderColor: primary ? palette.primaryDark : palette.cardBorder,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.iconBox,
          { backgroundColor: primary ? 'rgba(255,255,255,0.2)' : palette.infoSoft },
        ]}
      >
        <MaterialCommunityIcons
          name={icon}
          size={30}
          color={primary ? '#FFFFFF' : palette.primary}
        />
      </View>
      <View style={styles.menuText}>
        <Text
          variant="titleLarge"
          style={[styles.menuTitle, { color: primary ? '#FFFFFF' : palette.textPrimary }]}
        >
          {title}
        </Text>
        <Text
          variant="bodyMedium"
          style={{ color: primary ? 'rgba(255,255,255,0.88)' : palette.textSecondary, marginTop: 2 }}
        >
          {subtitle}
        </Text>
      </View>
      <MaterialCommunityIcons
        name="chevron-right"
        size={26}
        color={primary ? 'rgba(255,255,255,0.9)' : palette.textSecondary}
      />
    </Pressable>
  );
};

export const DashboardScreen: React.FC<Props> = ({ navigation }) => {
  const { signOut } = useAuth();
  const { appName, businessName } = useSettings();
  const { palette, isDark, toggleTheme } = useAppTheme();

  const [queuedCount, setQueuedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [snackMsg, setSnackMsg] = useState('');
  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      offlineQueue.list().then((items) => setQueuedCount(items.length)).catch(() => {});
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

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.primary }]}>
      <View style={[styles.header, { backgroundColor: palette.primary }]}>
        <View style={styles.headerLeft}>
          <Text variant="headlineMedium" style={styles.headerAppName}>
            {appName}
          </Text>
          <Text variant="bodyMedium" style={styles.headerSubtitle}>
            {businessName}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <IconButton
            icon={isDark ? 'weather-sunny' : 'weather-night'}
            iconColor="#FFFFFF"
            size={24}
            onPress={() => void toggleTheme()}
          />
          <IconButton
            icon="logout"
            iconColor="#FFFFFF"
            size={24}
            onPress={() => setLogoutDialogVisible(true)}
          />
        </View>
      </View>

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

        <Text variant="titleMedium" style={[styles.heading, { color: palette.textPrimary }]}>
          What would you like to do?
        </Text>

        <MenuCard
          title="Create New Tuple"
          subtitle="Enter bill, calculate weight & rate, add expenses and share PDF"
          icon="file-plus-outline"
          primary
          onPress={() => navigation.navigate('BillEntry', {})}
        />

        <MenuCard
          title="Bill History"
          subtitle="Find, view, edit, print or share past bills"
          icon="history"
          onPress={() => navigation.navigate('BillHistory')}
        />

        <MenuCard
          title="Customer Accounts"
          subtitle="See each customer's balance, payments & history"
          icon="account-group-outline"
          onPress={() => navigation.navigate('Customers')}
        />

        <MenuCard
          title="Expenses"
          subtitle="Check Ice, Packing Boys, Gumasta, Vehicle & extra costs"
          icon="cash-minus"
          onPress={() => navigation.navigate('ExpensesOverview')}
        />

        <View
          style={[
            styles.guideCard,
            { backgroundColor: palette.surface, borderColor: palette.cardBorder },
          ]}
        >
          <Text variant="titleSmall" style={{ fontWeight: '700', color: palette.primary, marginBottom: 6 }}>
            Simple 4-Step Bill Guide
          </Text>
          <Text variant="bodySmall" style={[styles.guideStep, { color: palette.textSecondary }]}>
            1. Fill customer, vehicle & boxes in Create New Tuple
          </Text>
          <Text variant="bodySmall" style={[styles.guideStep, { color: palette.textSecondary }]}>
            2. Enter deduction % (default 5%) & rate per kg
          </Text>
          <Text variant="bodySmall" style={[styles.guideStep, { color: palette.textSecondary }]}>
            3. Add Ice, Packing Boys, Gumasta & Vehicle charges
          </Text>
          <Text variant="bodySmall" style={[styles.guideStep, { color: palette.textSecondary }]}>
            4. Save & share one complete PDF on WhatsApp
          </Text>
        </View>
      </ScrollView>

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
    paddingTop: 10,
    paddingBottom: 18,
  },
  headerLeft: { flex: 1 },
  headerAppName: { color: '#FFFFFF', fontWeight: '800', letterSpacing: -0.3 },
  headerSubtitle: { color: 'rgba(255,255,255,0.88)', marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  body: { flex: 1, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  scrollContent: { padding: 18, paddingBottom: 34 },
  heading: { fontWeight: '700', marginBottom: 14, paddingHorizontal: 2 },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    marginBottom: 14,
    elevation: 2,
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  menuText: { flex: 1 },
  menuTitle: { fontWeight: '800', letterSpacing: -0.2 },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  guideCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginTop: 8,
  },
  guideStep: { marginBottom: 4, lineHeight: 20 },
});
