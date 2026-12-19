import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';
import { getNotifications } from '@/services/push.service';

/**
 * Local Notification + Haptics/Getaran untuk pasien (PRD F-P06).
 *
 * - Di Development Build / Preview APK: menampilkan notifikasi sistem di tray HP
 *   (banner + suara + getaran) baik saat aplikasi di foreground maupun background,
 *   serta mendukung tap notifikasi menuju halaman status antrean.
 * - Di Expo Go Android: tetap aman tanpa crash dan menjalankan getaran HP.
 */
export type VibrationLevel = 'warning' | 'urgent' | 'called';

const CHANNEL_ID = 'queue';

export class NotificationService {
  private prepared = false;

  /** Meminta izin notifikasi dan membuat Android Notification Channel berprioritas tinggi. */
  async prepare(requestPermission = true): Promise<boolean> {
    if (Platform.OS === 'web') return false;

    const N = getNotifications();
    if (!N) return false;

    try {
      if (Platform.OS === 'android' && !this.prepared) {
        await N.setNotificationChannelAsync(CHANNEL_ID, {
          name: 'Panggilan Antrean MedicQ',
          importance: N.AndroidImportance.MAX,
          vibrationPattern: [0, 350, 150, 350],
          lightColor: '#0284C7',
          sound: 'default',
          enableVibrate: true,
        });
      }

      let { status } = await N.getPermissionsAsync();
      if (requestPermission && status !== 'granted') {
        const req = await N.requestPermissionsAsync();
        status = req.status;
      }

      this.prepared = status === 'granted';
      return this.prepared;
    } catch {
      if (__DEV__) console.warn('[MedicQ] Gagal menyiapkan izin notifikasi:');
      return false;
    }
  }

  /** Tampilkan Local Notification di tray sistem HP (foreground maupun background). */
  async showLocalNotification(
    title: string,
    body: string,
    data: Record<string, string> = { screen: 'queue-status' },
  ): Promise<void> {
    if (Platform.OS === 'web') return;

    const N = getNotifications();
    if (!N) return;

    try {
      const granted = await this.prepare(false);
      if (!granted) return;

      await N.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: 'default',
          data,
          ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
        },
        trigger: null, // Langsung muncul seketika
      });
    } catch {
      if (__DEV__) console.warn('[MedicQ] Gagal menampilkan local notification:');
    }
  }

  /**
   * Getaran perangkat (Haptics + Vibration API Android):
   * - warning = nomor tepat di depan dipanggil
   * - urgent  = hampir giliran
   * - called  = nomor pasien sendiri dipanggil
   */
  async vibrate(level: VibrationLevel): Promise<void> {
    if (Platform.OS === 'web') return;

    try {
      if (level === 'warning') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        if (Platform.OS === 'android') {
          Vibration.vibrate([0, 250, 120, 250]);
        }
      } else if (level === 'urgent') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        if (Platform.OS === 'android') {
          Vibration.vibrate([0, 400, 150, 400]);
        }
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (Platform.OS === 'android') {
          Vibration.vibrate([0, 500, 200, 500, 200, 600]);
        }
      }
    } catch {
      if (__DEV__) console.warn('[MedicQ] Getaran perangkat gagal:');
    }
  }

  onForegroundMessage(_callback: (message: unknown) => void): () => void {
    return () => {};
  }
}

export const notificationService = new NotificationService();
