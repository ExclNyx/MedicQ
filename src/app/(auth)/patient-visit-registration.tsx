import { getFirebaseErrorMessage } from '@/services/errorMessages';
import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OutlineButton } from '@/components/ui/OutlineButton';
import { LocationPanel } from '@/components/location/LocationPanel';
import { PatientHeader } from '@/components/ui/PatientHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { GEOFENCE_ENFORCED } from '@/constants/clinic';
import { useClinicLocation } from '@/hooks/useClinicLocation';
import { useColors } from '@/hooks/useMedicQTheme';
import { useAuthStore } from '@/hooks/useAuthStore';
import { registrationService } from '@/services/registration.service';

export default function PatientVisitRegistrationScreen() {
  const user = useAuthStore(state => state.user);
  const ready = useAuthStore(state => state.isInitialized);
  if (!ready) return <ActivityIndicator style={styles.flex} />;
  if (user?.role !== 'patient') return <Redirect href="/" />;
  return <VisitForm key={user.uid} patientId={user.uid} />;
}

function VisitForm({ patientId }: { patientId: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const busy = useRef(false);
  const close = () => router.dismissTo('/(auth)/patient-access');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loc = useClinicLocation();
  const blocked = GEOFENCE_ENFORCED && !loc.inside;

  const handleSubmit = async () => {
    if (busy.current || blocked) return;
    busy.current = true;
    setError(null);
    setLoading(true);
    try {
      await registrationService.createRegistration(patientId);
      close();
    } catch (error) {
      busy.current = false;
      setError(getFirebaseErrorMessage(error));
      setLoading(false);
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 32 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <PatientHeader title="Daftar Kunjungan" subtitle="Kunjungan hari ini" showBack={!loading} onBack={close} />

        <View style={styles.body}>
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
            <Text style={[styles.title, { color: c.onSurface }]}>Verifikasi di loket</Text>
            <Text style={[styles.desc, { color: c.onSurfaceVariant }]}>
              Setelah mendaftar, tunjukkan identitas dan sampaikan keluhan di loket. Nomor antrean terbit setelah petugas menentukan poli.
            </Text>
          </View>

          {GEOFENCE_ENFORCED && <LocationPanel {...loc} />}

          {error && <Text accessibilityRole="alert" style={{ color: c.statusSkipped }}>{error}</Text>}
          <PrimaryButton label="Daftar sekarang" onPress={handleSubmit} loading={loading} disabled={blocked} />
          <OutlineButton label="Batal" disabled={loading} onPress={close} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  body: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 20, marginTop: -40, gap: 16 },
  card: { borderRadius: 24, padding: 22, borderWidth: 1, elevation: 2, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '800' },
  desc: { fontSize: 13, lineHeight: 20, marginTop: 6 },
});
