import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useAuthStore } from '@/hooks/useAuthStore';
import { useColors } from '@/hooks/useMedicQTheme';
import { notificationService } from '@/services/notification.service';
import { PushResult, registerDevice, sendPush } from '@/services/push.service';

/**
 * Pengaturan & Uji Notifikasi Lokal + Getaran + Push Token (Week 11 & 12).
 */
export function PushCard() {
  const c = useColors();
  const uid = useAuthStore((state) => state.user?.uid);
  const [result, setResult] = useState<PushResult | null>(null);
  const [localReady, setLocalReady] = useState<boolean>(false);
  const [info, setInfo] = useState<string | null>(null);

  const register = async () => {
    setInfo(null);
    const hasLocal = await notificationService.prepare();
    setLocalReady(hasLocal);

    if (uid && hasLocal) {
      setResult(await registerDevice(uid));
    } else {
      setResult({ status: "denied", message: "Notifikasi belum tersedia. Periksa izin di pengaturan perangkat." });
    }
  };


  const testLocalAlert = async () => {
    await notificationService.vibrate('called');
    await notificationService.showLocalNotification(
      'Giliran Anda! (Tes Lokal)',
      'Nomor antrean A-001 dipanggil. Ketuk notifikasi untuk membuka status antrean.',
      { screen: 'queue-status' },
    );
    setInfo(
      localReady
        ? 'Notifikasi lokal & getaran dipicu. Cek bilah notifikasi HP Anda.'
        : 'Getaran dipicu. Untuk banner notifikasi tray sistem, jalankan dari hasil build APK.',
    );
  };

  const sendTestPush = async () => {
    if (result?.status !== 'registered') return;
    try {
      await sendPush(result.token, {
        title: 'Tes Push Notifikasi MedicQ',
        body: 'Ketuk untuk membuka status antrean.',
        data: { screen: 'queue-status' },
      });
      setInfo('Pesan terkirim ke Expo Push Service.');
    } catch {
      setInfo('Pesan gagal dikirim. Periksa koneksi dan coba lagi.');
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
      <Text style={[styles.title, { color: c.onSurface }]}>Notifikasi & Getaran</Text>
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


      {info ? (
        <Text style={{ color: c.primary, fontSize: 12, fontWeight: '600' }}>{info}</Text>
      ) : null}

      {__DEV__ && localReady ? (
        <PrimaryButton label="Tes Notifikasi Lokal & Getaran" onPress={testLocalAlert} />
      ) : null}

      <OutlineButton
        label="Aktifkan notifikasi"
        icon="refresh-outline"
        onPress={register}
      />

      {__DEV__ && result?.status === 'registered' ? (
        <OutlineButton
          label="Kirim Push Uji (Remote)"
          icon="paper-plane-outline"
          onPress={sendTestPush}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 20, borderWidth: 1, gap: 12 },
  title: { fontSize: 16, fontWeight: '700' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 12 },
  chipText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
});
