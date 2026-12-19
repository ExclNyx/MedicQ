import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DisplayBoard } from '@/components/display/DisplayBoard';
import { displayPalette } from '@/constants/colors';
import { DEFAULT_SERVICES, getServiceById } from '@/constants/poli-options';
import { useAuthStore } from '@/hooks/useAuthStore';
import { queueRepository } from '@/services/queue.repository';
import type { QueueModel } from '@/types';

export default function DisplayScreen() {
  const { serviceId } = useLocalSearchParams<{ serviceId?: string }>();
  const initialized = useAuthStore(state => state.isInitialized);
  const user = useAuthStore(state => state.user);
  if (!initialized) return <ActivityIndicator />;
  if (!user) return <Redirect href="/(auth)/login" />;
  const service = getServiceById(serviceId ?? '') ?? DEFAULT_SERVICES[0];
  return <Board key={service.id} service={service} />;
}

function Board({ service }: { service: typeof DEFAULT_SERVICES[number] }) {
  const [queues, setQueues] = useState<QueueModel[]>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    return queueRepository.listenPublicByService(service.id, items => {
      setQueues(items);
      setFailed(false);
    }, () => setFailed(true));
  }, [service.id, revision]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
          <Text style={styles.action}>Keluar mode TV</Text>
        </Pressable>
      </View>
      {failed ? (
        <Pressable accessibilityRole="button" onPress={() => setRevision(n => n + 1)}>
          <Text style={styles.action}>Antrean gagal dimuat. Ketuk untuk mencoba lagi.</Text>
        </Pressable>
      ) : !queues ? <ActivityIndicator color={displayPalette.onBg} /> : (
        <DisplayBoard
          service={service}
          currentQueue={queues.find(q => q.status === 'CALLED' || q.status === 'SERVING') ?? null}
          nextQueues={queues.filter(q => q.status === 'WAITING')}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: displayPalette.bg },
  bar: { alignItems: 'flex-end', backgroundColor: displayPalette.headerBg },
  action: { color: displayPalette.onBg, padding: 14, textAlign: 'center', fontWeight: '700' },
});
