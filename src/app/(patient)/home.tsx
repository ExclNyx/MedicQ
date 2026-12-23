import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PushCard } from '@/components/push/PushCard';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { PatientHeader } from '@/components/ui/PatientHeader';
import { QueueCard } from '@/components/ui/QueueCard';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useColors } from '@/hooks/useMedicQTheme';
import { useAuthStore } from '@/hooks/useAuthStore';
import { usePatientQueue } from '@/hooks/usePatientQueue';
import { authService } from '@/services/auth.service';

export default function PatientHomeScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const { myQueue, position, currentServing, aheadQueues, isLoading, error, retry } = usePatientQueue();

  const todayLabel = format(new Date(), 'EEEE, d MMMM yyyy', { locale: id });

  const logout = async () => {
    await authService.signOut();
    useAuthStore.getState().setUser(null);
    router.replace('/(auth)/login');
  };

  if (isLoading) {
    return (
      <View style={[styles.loadingScreen, { backgroundColor: c.background }]}>
        <ActivityIndicator size="large" color={c.primary} />
        <Text style={[styles.loadingText, { color: c.onSurfaceVariant }]}>Memuat nomor antrean…</Text>
      </View>
    );
  }

  if (!myQueue) {
    return (
      <View style={[styles.loadingScreen, { backgroundColor: c.background, paddingHorizontal: 24 }]}>
        <Ionicons name={error ? 'alert-circle-outline' : 'ticket-outline'} size={38} color={c.primary} />
        <Text style={[styles.statusTitle, { color: c.onSurface, textAlign: 'center', marginTop: 12 }]}>
          {error ? 'Antrean belum dapat dimuat' : 'Nomor antrean belum tersedia'}
        </Text>
        <Text style={[styles.loadingText, { color: c.onSurfaceVariant, textAlign: 'center' }]}>
          {error ?? 'Periksa status kunjungan Anda atau hubungi petugas di loket.'}
        </Text>
        {error ? <OutlineButton label="Coba lagi" onPress={retry} /> : null}
        <OutlineButton
          label="Kembali ke kunjungan saya"
          icon="chevron-back"
          onPress={() => router.replace('/(auth)/patient-access')}
        />
      </View>
    );
  }


  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: 32 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <PatientHeader
          title=""
          showBack={false}
          right={
            <View style={styles.headerButtons}>
              <ThemeToggle />
              <TouchableOpacity
                onPress={logout}
                style={[styles.iconBtn, { backgroundColor: 'rgba(255,255,255,0.14)' }]}
                accessibilityRole="button"
                accessibilityLabel="Keluar"
              >
                <Ionicons name="log-out-outline" size={20} color={c.onPrimary} />
              </TouchableOpacity>
            </View>
          }
        >
          <Text style={[styles.greeting, { color: c.onPrimaryMuted }]}>Halo,</Text>
          <Text style={[styles.name, { color: c.onPrimary }]}>{user?.displayName || 'Pasien'}</Text>
          <Text style={[styles.date, { color: c.onPrimaryMuted }]}>{todayLabel}</Text>
        </PatientHeader>

        <View style={styles.body}>
          {error ? <OutlineButton label={error + " Coba lagi"} onPress={retry} /> : null}
          <QueueCard
            queue={myQueue}
            position={position}
            currentServing={currentServing}
            aheadQueues={aheadQueues}
          />

          <TouchableOpacity
            style={[styles.quickRow, { backgroundColor: c.surface, borderColor: c.cardBorder }]}
            onPress={() => router.push('/(patient)/queue-status')}
            activeOpacity={0.8}
          >
            <View style={[styles.quickIcon, { backgroundColor: c.surfaceSoft }]}>
              <Ionicons name="list-outline" size={20} color={c.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.quickTitle, { color: c.onSurface }]}>Detail Antrean</Text>
              <Text style={[styles.quickSub, { color: c.onSurfaceVariant }]}>Lihat urutan dan status terbaru</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.onSurfaceVariant} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickRow, { backgroundColor: c.surface, borderColor: c.cardBorder }]}
            onPress={() => router.push('/(patient)/history')}
            activeOpacity={0.8}
          >
            <View style={[styles.quickIcon, { backgroundColor: c.surfaceSoft }]}>
              <Ionicons name="time-outline" size={20} color={c.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.quickTitle, { color: c.onSurface }]}>Riwayat Kunjungan</Text>
              <Text style={[styles.quickSub, { color: c.onSurfaceVariant }]}>Lihat kunjungan sebelumnya</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.onSurfaceVariant} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickRow, { backgroundColor: c.surface, borderColor: c.cardBorder }]}
            onPress={() => router.push('/(auth)/edit-profile')}
            activeOpacity={0.8}
          >
            <View style={[styles.quickIcon, { backgroundColor: c.surfaceSoft }]}>
              <Ionicons name="person-outline" size={20} color={c.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.quickTitle, { color: c.onSurface }]}>Ubah Profil</Text>
              <Text style={[styles.quickSub, { color: c.onSurfaceVariant }]}>Perbarui nama, alamat, dan nomor HP</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.onSurfaceVariant} />
          </TouchableOpacity>

          <PushCard />

          <OutlineButton
            label="Muat ulang antrean"
            icon="sync-outline"
            onPress={retry}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  greeting: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  name: { fontSize: 26, fontWeight: '800', marginTop: 2, lineHeight: 34 },
  date: { fontSize: 13, lineHeight: 18, marginTop: 6, flexShrink: 1 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  body: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 20, marginTop: -40, gap: 14 },
  statusTitle: { fontSize: 15, lineHeight: 20, fontWeight: '800' },
  loadingScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { fontSize: 13 },
  quickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 15, borderWidth: 1 },
  quickIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickTitle: { fontSize: 14, fontWeight: '800', lineHeight: 19 },
  quickSub: { fontSize: 11, lineHeight: 16, marginTop: 2 },
});
