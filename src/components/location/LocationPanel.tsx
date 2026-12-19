import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { CLINIC } from '@/constants/clinic';
import { useColors } from '@/hooks/useMedicQTheme';
import type { useClinicLocation } from '@/hooks/useClinicLocation';
import { ClinicMap } from './ClinicMap';

type Props = ReturnType<typeof useClinicLocation>;

export function LocationPanel({ permission, coords, address, error, distance, inside, refresh }: Props) {
  const c = useColors();
  const status =
    permission === 'denied'
      ? { icon: 'lock-closed-outline' as const, text: 'Izin lokasi ditolak. Aktifkan di pengaturan agar bisa mendaftar.', ok: false }
      : distance === null
        ? { icon: 'locate-outline' as const, text: 'Membaca lokasi…', ok: false }
        : inside
          ? { icon: 'checkmark-circle-outline' as const, text: `Anda di area ${CLINIC.name} (${distance} m dari titik pusat)`, ok: true }
          : { icon: 'close-circle-outline' as const, text: `Di luar area. Jarak ${distance} m, batas ${CLINIC.radius} m`, ok: false };

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
      <Text style={[styles.title, { color: c.onSurface }]}>Lokasi Anda</Text>
      <ClinicMap coords={coords} />

      <View style={[styles.chip, { backgroundColor: status.ok ? c.successBg : c.errorContainer }]}>
        <Ionicons name={status.icon} size={18} color={status.ok ? c.success : c.error} />
        <Text style={[styles.chipText, { color: status.ok ? c.success : c.error }]}>{status.text}</Text>
      </View>

      {coords ? (
        <View style={styles.rows}>
          <Text style={{ color: c.onSurfaceVariant }}>Latitude: {coords.latitude.toFixed(6)}</Text>
          <Text style={{ color: c.onSurfaceVariant }}>Longitude: {coords.longitude.toFixed(6)}</Text>
          <Text style={{ color: c.onSurfaceVariant }}>Akurasi: ±{Math.round(coords.accuracy ?? 0)} m</Text>
          <Text style={{ color: c.onSurfaceVariant }}>Alamat: {address ?? '-'}</Text>
        </View>
      ) : null}
      {error ? <Text style={{ color: c.error, fontSize: 12 }}>{error}</Text> : null}

      {permission === 'denied' ? (
        <OutlineButton label="Buka Pengaturan" icon="settings-outline" onPress={() => Linking.openSettings()} />
      ) : (
        <OutlineButton label="Ambil Lokasi" icon="navigate-outline" onPress={refresh} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 20, borderWidth: 1, gap: 12 },
  title: { fontSize: 16, fontWeight: '700' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 12 },
  chipText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  rows: { gap: 2 },
});
