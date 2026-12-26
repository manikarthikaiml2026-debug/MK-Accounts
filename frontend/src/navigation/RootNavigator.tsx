import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text } from 'react-native-paper';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useAppTheme } from '../context/ThemeContext';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { DashboardScreen } from '../screens/dashboard/DashboardScreen';
import { BillEntryScreen } from '../screens/bills/BillEntryScreen';
import { BillCalculationScreen } from '../screens/bills/BillCalculationScreen';
import { BillExpensesScreen } from '../screens/bills/BillExpensesScreen';
import { BillSummaryScreen } from '../screens/bills/BillSummaryScreen';
import { BillHistoryScreen } from '../screens/bills/BillHistoryScreen';
import { CustomersScreen } from '../screens/customers/CustomersScreen';
import { CustomerLedgerScreen } from '../screens/customers/CustomerLedgerScreen';
import { ExpensesOverviewScreen } from '../screens/expenses/ExpensesOverviewScreen';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  const { user, isBootstrapping } = useAuth();
  const { appName, businessName } = useSettings();
  const { isDark, palette } = useAppTheme();

  if (isBootstrapping) {
    return (
      <View style={[styles.splash, { backgroundColor: palette.primary }]}>
        <ActivityIndicator size="large" color="#FFFFFF" />
        <Text variant="headlineMedium" style={styles.splashTitle}>
          {appName}
        </Text>
        <Text variant="bodyMedium" style={styles.splashSubtitle}>
          {businessName}
        </Text>
      </View>
    );
  }

  const navTheme = isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: palette.background,
          card: palette.surface,
          text: palette.textPrimary,
          border: palette.cardBorder,
          primary: palette.primary,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: palette.background,
          card: palette.surface,
          text: palette.textPrimary,
          border: palette.cardBorder,
          primary: palette.primary,
        },
      };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: palette.primary },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
          animation: 'slide_from_right',
        }}
      >
        {!user ? (
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        ) : (
          <>
            <Stack.Screen
              name="Dashboard"
              component={DashboardScreen}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="BillEntry"
              component={BillEntryScreen}
              options={{ title: 'Step 1: Bill Details' }}
            />
            <Stack.Screen
              name="BillCalculation"
              component={BillCalculationScreen}
              options={{ title: 'Step 2: Weight & Rate' }}
            />
            <Stack.Screen
              name="BillExpenses"
              component={BillExpensesScreen}
              options={{ title: 'Step 3: Expenses' }}
            />
            <Stack.Screen
              name="BillSummary"
              component={BillSummaryScreen}
              options={{ title: 'Step 4: Summary & PDF' }}
            />
            <Stack.Screen
              name="BillHistory"
              component={BillHistoryScreen}
              options={{ title: 'Bill History' }}
            />
            <Stack.Screen
              name="Customers"
              component={CustomersScreen}
              options={{ title: 'Customer Accounts' }}
            />
            <Stack.Screen
              name="CustomerLedger"
              component={CustomerLedgerScreen}
              options={({ route }) => ({
                title: route.params.customerName || 'Customer Balance',
              })}
            />
            <Stack.Screen
              name="ExpensesOverview"
              component={ExpensesOverviewScreen}
              options={{ title: 'Expenses' }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  splashTitle: { color: '#FFFFFF', fontWeight: '800', marginTop: 18 },
  splashSubtitle: { color: 'rgba(255,255,255,0.85)', marginTop: 4 },
});
