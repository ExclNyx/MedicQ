import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { router, useFocusEffect } from 'expo-router';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StaffHeader } from '@/components/ui/StaffHeader';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { DEFAULT_SERVICES } from '@/constants/poli-options';
import { useColors } from '@/hooks/useMedicQTheme';
import { Collections, db, getTodayString } from '@/services/firebase';
import { getFirebaseErrorMessage } from '@/services/errorMessages';
import type { QueueStatus } from '@/types';

interface Entry {
  id: string;
  serviceId: string;
  queueNumber: string;
  status: QueueStatus;
  queueOrder: number;
}

function useDailyQueues() {
  const [rows, setRows] = useState<Entry[]>();
  const [error, setError] = useState<string>();
  const retry = useRef<(() => void) | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    let stop: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const subscribe = () => {
      clearTimeout(timer);
      stop?.();
      setRows(undefined);
      setError(undefined);
      const day = getTodayString();
      const today = query(collection(db, Collections.PUBLIC_QUEUES), where('visitDate', '==', day));
      stop = onSnapshot(today, snapshot => {
        if (!active || day !== getTodayString()) return;
        setRows(snapshot.docs.map(item => {
          const data = item.data();
          return {
            id: item.id,
            serviceId: data.serviceId,
            queueNumber: data.queueNumber,
            status: data.status,
            queueOrder: data.queueOrder ?? data.sequenceNumber,
          };
        }));
      }, err => {
        if (active) setError(getFirebaseErrorMessage(err));
      });
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(subscribe, Math.max(1, midnight.getTime() - Date.now()));
    };
    retry.current = subscribe;
    subscribe();
    return () => {
      retry.current = null;
      active = false;
      clearTimeout(timer);
      stop?.();
    };
  }, []));
  return { rows, error, retry: () => retry.current?.() };
}

function summarize(entries: Entry[]) {
  return {
    waiting: entries.filter(row => row.status === 'WAITING').length,
    active: entries.filter(row => row.status === 'CALLED' || row.status === 'SERVING'),
    done: entries.filter(row => row.status === 'COMPLETED').length,
  };
}

export function AdminReport({ serviceId }: { serviceId?: string }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { rows, error, retry } = useDailyQueues();
  const service = DEFAULT_SERVICES.find(s => s.id === serviceId);
  const entries = useMemo(() => {
    if (!rows) return [];
    if (!service) return rows;
    return rows.filter(item => item.serviceId === service.id).sort((a, b) => a.queueOrder - b.queueOrder);
  }, [rows, service]);
  const counts = useMemo(() => summarize(entries), [entries]);
  const date = format(new Date(), 'EEEE, d MMMM yyyy', { locale: localeId });
  const card = [styles.card, { backgroundColor: c.surface, borderColor: c.cardBorder }];
  const back = () => router.canGoBack() ? router.back() : router.replace('/(admin)/dashboard');
  const ready = !!rows && !error;
  const header = (
    <View style={styles.content}>
      <StaffHeader title={service?.name ?? 'Antrean hari ini'} subtitle={date}
        showBack={!!service} onBack={back} showLogout={!service} />
      <View style={styles.summary}>
        {error ? (
          <View style={card}>
            <Text accessibilityRole="alert" style={{ color: c.error }}>{error}</Text>
            <OutlineButton label="Coba lagi" onPress={retry} />
          </View>
        ) : !rows ? (
          <View style={card}><ActivityIndicator color={c.primary} /></View>
        ) : (
          <>
            <View style={card}>
              <Text style={[styles.title, { color: c.onSurface }]}>
                {entries.length} nomor diterbitkan
              </Text>
              <View style={styles.stats}>
                {Object.entries({ Menunggu: counts.waiting, Dilayani: counts.active.length, Selesai: counts.done }).map(([label, value]) => (
                  <View key={label} style={[styles.stat, { backgroundColor: c.surfaceSoft }]}>
                    <Text style={[styles.value, { color: c.primary }]}>{value}</Text>
                    <Text style={{ color: c.onSurfaceVariant }}>{label}</Text>
                  </View>
                ))}
              </View>
              {service && <OutlineButton label="Buka layar ruang tunggu" icon="tv-outline"
                onPress={() => router.push({ pathname: '/display', params: { serviceId: service.id } })} />}
            </View>
            <Text style={[styles.title, { color: c.onSurface }]}>{service ? 'Daftar nomor' : 'Ringkasan per poli'}</Text>
            {!service && DEFAULT_SERVICES.map(poli => {
              const stats = summarize(entries.filter(item => item.serviceId === poli.id));
              return (
                <Pressable accessibilityRole="button" key={poli.id} style={[...card, styles.row]}
                  onPress={() => router.push({ pathname: '/(admin)/[slug]', params: { slug: poli.id } })}>
                  <View style={styles.copy}>
                    <Text style={[styles.title, { color: c.onSurface }]}>{poli.name}</Text>
                    <Text style={{ color: c.primary }}>
                      {stats.active.length ? 'Dilayani ' + stats.active.map(q => q.queueNumber).join(', ') : 'Belum ada panggilan aktif'}
                    </Text>
                    <Text style={{ color: c.onSurfaceVariant }}>{stats.waiting} menunggu · {stats.done} selesai</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={21} color={c.primary} />
                </Pressable>
              );
            })}
          </>
        )}
      </View>
    </View>
  );
  return (
    <FlatList style={{ backgroundColor: c.background, flex: 1 }}
      contentContainerStyle={{ paddingBottom: 28 + inset.bottom }}
      ListHeaderComponent={header}
      data={ready && service ? entries : []}
      ListEmptyComponent={ready && service ? <Text style={[styles.empty, { color: c.onSurfaceVariant }]}>Belum ada nomor untuk poli ini.</Text> : undefined}
      keyExtractor={item => item.id}
      renderItem={({ item }) => (
        <View style={styles.content}>
          <View style={[...card, styles.row, styles.entry]}>
            <Text style={[styles.title, { color: c.primary }]}>{item.queueNumber}</Text>
            <Text style={{ color: c.onSurface }}>
              {item.status === 'WAITING' ? 'Menunggu' : item.status === 'CALLED' ? 'Dipanggil'
                : item.status === 'SERVING' ? 'Dilayani' : item.status === 'COMPLETED' ? 'Selesai'
                : item.status === 'SKIPPED' ? 'Dilewati' : 'Dibatalkan'}
            </Text>
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  summary: { paddingHorizontal: 18, marginTop: -40, gap: 14 },
  card: { padding: 17, borderRadius: 20, borderWidth: 1, gap: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexGrow: 1, alignItems: 'center', padding: 9, borderRadius: 12 },
  value: { fontWeight: '900', fontSize: 25 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  copy: { flex: 1, gap: 6 },
  entry: { marginTop: 10, marginHorizontal: 18, flexWrap: 'wrap' },
  empty: { textAlign: 'center', margin: 18 },
});
