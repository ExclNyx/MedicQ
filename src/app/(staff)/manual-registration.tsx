import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormField } from '@/components/ui/FormField';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { StaffHeader } from '@/components/ui/StaffHeader';
import { DEFAULT_SERVICES, getServiceById } from '@/constants/poli-options';
import { useAuthStore } from '@/hooks/useAuthStore';
import { useColors } from '@/hooks/useMedicQTheme';
import { useQueueStore } from '@/hooks/useQueueStore';
import { getFirebaseErrorMessage } from '@/services/errorMessages';
import { queueService } from '@/services/queue.service';

export default function ManualRegistration() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const uid = useAuthStore(state => state.user?.uid);
  const selected = useQueueStore(state => state.selectedServiceId);
  const select = useQueueStore(state => state.setSelectedServiceId);
  const [service, setService] = useState(() => getServiceById(selected) ?? DEFAULT_SERVICES[0]);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [number, setNumber] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [registrationId, setRegistrationId] = useState(() => queueService.newManualVisitId());

  const submit = async () => {
    if (busy.current || !uid || !name.trim() || number) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      const ticket = await queueService.registerManual({
        registrationId, staffId: uid, patientName: name, serviceId: service.id, complaintNote: note,
      });
      select(service.id);
      setNumber(ticket);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const nextPatient = () => {
    setRegistrationId(queueService.newManualVisitId());
    setName('');
    setNote('');
    setNumber('');
    setError('');
  };

  return (
    <ScrollView style={{ backgroundColor: c.background }} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
      <StaffHeader title="Daftar di loket" subtitle="Pasien tanpa aplikasi" showBack={!saving} showLogout={false} />
      <View style={styles.body}>
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
          {number ? (
            <>
              <Text accessibilityRole="header" style={[styles.title, { color: c.onSurface }]}>Nomor antrean terbit</Text>
              <Text accessibilityLiveRegion="polite" style={[styles.number, { color: c.primary }]}>{number}</Text>
              <Text style={[styles.title, { color: c.onSurface }]}>{name.trim()} · {service.name}</Text>
              <Text style={{ color: c.onSurfaceVariant }}>Sampaikan nomor ini kepada pasien sebelum memanggil nomor berikutnya.</Text>
              <PrimaryButton label="Kembali ke dasbor" onPress={() => router.dismissTo('/(staff)/dashboard')} />
              <OutlineButton label="Daftarkan pasien lain" onPress={nextPatient} icon="person-add-outline" />
            </>
          ) : (
            <>
              <FormField label="Nama lengkap pasien" value={name} onChangeText={setName}
                autoCapitalize="words" maxLength={160} editable={!saving} />
              <FormField label="Keluhan (opsional)" value={note} onChangeText={setNote}
                maxLength={500} multiline editable={!saving} />
              <Text style={[styles.title, { color: c.onSurface }]}>Poli tujuan</Text>
              <View style={styles.options}>
                {DEFAULT_SERVICES.map(item => {
                  const active = item.id === service.id;
                  return (
                    <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: active }}
                      onPress={() => setService(item)} disabled={saving}
                      style={[styles.option, { backgroundColor: active ? c.primaryContainer : c.surface,
                        borderColor: active ? c.primary : c.outlineVariant }]}>
                      <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={20} color={c.primary} />
                      <Text style={{ flex: 1, color: c.onSurface }}>{item.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={{ color: c.onSurfaceVariant }}>Pastikan identitas dan poli sudah benar. Pasien langsung masuk daftar tunggu.</Text>
              {!!error && <Text accessibilityRole="alert" style={{ color: c.error }}>{error}</Text>}
              <PrimaryButton label="Terbitkan nomor antrean" onPress={submit} loading={saving} disabled={!name.trim()} />
            </>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: 18, marginTop: -36 },
  card: { borderWidth: 1, borderRadius: 22, padding: 18, gap: 16 },
  title: { fontSize: 16, fontWeight: '700' },
  number: { fontSize: 44, fontWeight: '800', textAlign: 'center' },
  options: { gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, minHeight: 48, borderWidth: 1, borderRadius: 12 },
});
