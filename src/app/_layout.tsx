import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NetworkStatusBanner } from '@/components/ui/NetworkStatusBanner';
import { useAppLifecycle } from '@/hooks/useAppLifecycle';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/hooks/useAuthStore';
import { ThemeProvider, useColors } from '@/hooks/useMedicQTheme';
import { usePushNavigation } from '@/hooks/usePushNavigation';

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <View style={[styles.loader, { backgroundColor: '#fff', padding: 24, gap: 16 }]}>
      <Text accessibilityRole="alert" style={{ color: '#183047', textAlign: 'center' }}>
        Halaman ini gagal ditampilkan. Coba buka kembali.
      </Text>
      <Pressable accessibilityRole="button" onPress={retry} style={{ padding: 14 }}>
        <Text style={{ color: '#0369a1', fontWeight: '700' }}>Coba lagi</Text>
      </Pressable>
    </View>
  );
}

function RootNavigator() {
  const c = useColors();
  const hasHydrated = useAuthStore((state) => state.hasHydrated);

  // Sinkronisasi sesi autentikasi Firebase & profil pengguna ke Global State
  useAuth();

  // Deep link navigasi ketika pengguna mengetuk push notification
  usePushNavigation();

  // Pantau perubahan lifecycle aplikasi (active / inactive / background) secara global
  useAppLifecycle({
    onForeground: () => {
      if (__DEV__) {
        console.log('[MedicQ] AppState -> active (foreground)');
      }
    },
    onBackground: () => {
      if (__DEV__) {
        console.log('[MedicQ] AppState -> background');
      }
    },
  });

  // Rehydration Guard: tunggu AsyncStorage memulihkan state tersimpan sebelum render layar
  if (!hasHydrated) {
    return (
      <View style={[styles.loader, { backgroundColor: c.background }]}>
        <ActivityIndicator size="large" color={c.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <NetworkStatusBanner />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(patient)" />
        <Stack.Screen name="(staff)" />
        <Stack.Screen name="(admin)" />
        <Stack.Screen name="display" />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <RootNavigator />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
