import { Redirect, Stack, useSegments } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { useAuthStore } from '@/hooks/useAuthStore';
import { useColors } from '@/hooks/useMedicQTheme';
import { usePatientAlerts } from '@/hooks/usePatientAlerts';
import { PatientQueueContext, usePatientSubscription } from '@/hooks/usePatientQueue';

export default function PatientLayout() {
  const user = useAuthStore(state => state.user);
  const ready = useAuthStore(state => state.isInitialized);
  if (!ready) return <ActivityIndicator style={styles.center} />;
  if (!user) return <Redirect href="/(auth)/login" />;
  if (user.role !== 'patient') return <Redirect href="/" />;
  return <PatientStack key={user.uid} uid={user.uid} />;
}

function PatientStack({ uid }: { uid: string }) {
  const c = useColors();
  const segments = useSegments();
  const viewingHistory = segments[segments.length - 1] === 'history';
  const queue = usePatientSubscription(uid);
  usePatientAlerts(queue.myQueue, queue.position, queue.aheadQueues);

  if (!viewingHistory && queue.registrationError) {
    return (
      <View style={styles.center}>
        <Text accessibilityRole="alert" style={{ color: c.onSurface }}>{queue.registrationError}</Text>
        <OutlineButton label="Coba lagi" onPress={queue.retry} />
      </View>
    );
  }
  if (!viewingHistory && queue.myRegistration === undefined) return <ActivityIndicator style={styles.center} color={c.primary} />;
  if (!viewingHistory && !queue.hasAccess) return <Redirect href="/(auth)/patient-access" />;

  return (
    <PatientQueueContext.Provider value={queue}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
        <Stack.Screen name="home" />
        <Stack.Screen name="queue-status" />
        <Stack.Screen name="history" />
      </Stack>
    </PatientQueueContext.Provider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
});
