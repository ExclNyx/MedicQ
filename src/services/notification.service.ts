import * as Haptics from 'expo-haptics';
import { Alert, Platform } from 'react-native';

/**
 * Notifikasi + haptics untuk pasien (PRD F-P06).
 *
 * Sengaja TIDAK memuat expo-notifications: modul native-nya tidak ada di
 * Expo Go Android dan di development build lama, sehingga import-nya memicu
 * error "Cannot find native module 'ExpoTopicSubscriptionModule'".
 *
 *  - Haptics (expo-haptics) jalan di Expo Go dan development build.
 *  - Pemberitahuan memakai Alert di dalam aplikasi.
 *  - Semua pemanggilan dibungkus try/catch agar kegagalan perangkat tidak
 *    membuat aplikasi crash.
 *
 * Untuk notifikasi di tray sistem, buat Development Build lalu tambahkan
 * pemanggilan expo-notifications di showLocalNotification().
 */
export type VibrationLevel = 'warning' | 'urgent' | 'called';

export class NotificationService {
  /** Dipertahankan agar pemanggil tidak berubah. Alert tidak butuh izin. */
  async prepare(): Promise<boolean> {
    return false;
  }

  /** Tampilkan pemberitahuan di dalam aplikasi. */
  async showLocalNotification(title: string, body: string): Promise<void> {
    if (Platform.OS === 'web') return;
    Alert.alert(title, body);
  }

  /**
   * warning = nomor di depan dipanggil, urgent = hampir giliran,
   * called  = nomor pasien dipanggil.
   */
  async vibrate(level: VibrationLevel): Promise<void> {
    if (Platform.OS === 'web') return;

    try {
      if (level === 'warning') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } else if (level === 'urgent') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      console.warn('[MedicQ] Haptics gagal:', error);
    }
  }

  onForegroundMessage(_callback: (message: unknown) => void): () => void {
    return () => {};
  }
}

export const notificationService = new NotificationService();
