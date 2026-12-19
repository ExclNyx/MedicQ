import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuthStore } from '@/hooks/useAuthStore';
import { useColors } from '@/hooks/useMedicQTheme';

/**
 * Entry route aplikasi ('/').
 * Mengarahkan pengguna sesuai status login dan role dari Global State.
 * Layar TV ruang tunggu tetap dapat diakses melalui rute '/display'.
 */
export default function IndexScreen() {
  const c = useColors();
  const user = useAuthStore((state) => state.user);
  const isInitialized = useAuthStore((state) => state.isInitialized);

  if (!isInitialized) {
    return (
      <View style={[styles.loader, { backgroundColor: c.background }]}>
        <ActivityIndicator size="large" color={c.primary} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  if (user.role === 'admin') {
    return <Redirect href="/(admin)/dashboard" />;
  }

  if (user.role === 'staff') {
    return <Redirect href="/(staff)/dashboard" />;
  }

  return <Redirect href="/(auth)/patient-access" />;
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
