import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MobileShelfProvider } from '../lib/shelf';

export default function RootLayout() {
  return <SafeAreaProvider>
    <MobileShelfProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#17110e' } }} />
    </MobileShelfProvider>
  </SafeAreaProvider>;
}
