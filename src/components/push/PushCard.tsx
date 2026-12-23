import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { useAuthStore } from '@/hooks/useAuthStore';
import { useColors } from '@/hooks/useMedicQTheme';
import { notificationService } from '@/services/notification.service';
import { getNotifications, type PushResult, registerDevice } from '@/services/push.service';

export function PushCard() {
  const c = useColors();
  const uid = useAuthStore((state) => state.user?.uid);
  const [result, setResult] = useState<PushResult | null>(null);
  const [saving, setSaving] = useState(false);

  if (!uid || !getNotifications()) return null;

  const register = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const enabled = await notificationService.prepare();
      setResult(enabled
        ? await registerDevice(uid)
        : { status: 'denied', message: 'Periksa izin notifikasi MedicQ di pengaturan ponsel.' });
    } finally {
      setSaving(false);
    }
  };

  const ok = result?.status === 'registered';
  const text = !result
    ? 'Aktifkan notifikasi untuk menerima panggilan antrean.'
    : result.status === 'registered'
      ? 'Perangkat terdaftar untuk notifikasi antrean.'
      : result.message;

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
      <Text style={[styles.title, { color: c.onSurface }]}>Notifikasi antrean</Text>
      <View style={[styles.chip, { backgroundColor: ok ? c.successBg : c.surfaceSoft }]}>
        <Ionicons
          name={ok ? 'notifications' : 'notifications-off-outline'}
          size={18}
          color={ok ? c.success : c.onSurfaceVariant}
        />
        <Text style={[styles.chipText, { color: ok ? c.success : c.onSurfaceVariant }]}>
          {text}
        </Text>
      </View>

      {!ok && (
        <OutlineButton
          label={saving ? 'Mengaktifkan…' : result ? 'Coba lagi' : 'Aktifkan notifikasi'}
          icon="notifications-outline"
          disabled={saving}
          onPress={register}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 20, borderWidth: 1, gap: 12 },
  title: { fontSize: 16, fontWeight: '700' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 12 },
  chipText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
});
