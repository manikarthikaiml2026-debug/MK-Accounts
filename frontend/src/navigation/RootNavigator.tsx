import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
  type LinkingOptions,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text } from 'react-native-paper';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useAppTheme } from '../context/ThemeContext';
import { FONT } from '../theme/theme';
import { AnimatedLoader } from '../components/AnimatedLoader';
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
import { LogHistoryScreen } from '../screens/audit/LogHistoryScreen';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

// Gives every screen a real browser URL/history entry so Android/browser Back always steps back cleanly!
const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['https://mk-accounts-backend.vercel.app', 'http://localhost:8081'],
  config: {
    screens: {
      Login: 'login',
      Dashboard: '',
      BillEntry: 'bill/:billId?',
      BillCalculation: 'bill/:billId/calc',
      BillExpenses: 'bill/:billId/expenses',
      BillSummary: 'bill/:billId/summary',
      BillHistory: 'history',
      Customers: 'customers',
      CustomerLedger: 'customers/:customerId',
      ExpensesOverview: 'expenses',
      LogHistory: 'logs',
    },
  },
};

export const RootNavigator: React.FC = () => {
  const { user, isBootstrapping } = useAuth();
  const { appName, businessName } = useSettings();
  const { isDark, palette } = useAppTheme();

  if (isBootstrapping) {
    return <AnimatedLoader fullScreen dark message="Preparing your accounts..." />;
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
    <NavigationContainer theme={navTheme} linking={linking}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: palette.primaryDark },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontFamily: FONT.bold, fontSize: 17.5, letterSpacing: 0.1 },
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
                title: route.params.customerName
                  ? `${route.params.customerName} — History`
                  : 'Transaction History',
              })}
            />
            <Stack.Screen
              name="ExpensesOverview"
              component={ExpensesOverviewScreen}
              options={{ title: 'Expenses' }}
            />
            <Stack.Screen
              name="LogHistory"
              component={LogHistoryScreen}
              options={{ title: 'Log History' }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  splashTitle: { color: '#FFFFFF', fontSize: 30, fontWeight: '800', letterSpacing: -0.4 },
  splashSubtitle: { fontSize: 12.5, fontWeight: '800', letterSpacing: 2, marginTop: 4 },
});
