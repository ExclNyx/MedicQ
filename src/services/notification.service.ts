import * as Haptics from 'expo-haptics';
import { Alert, AppState, Platform } from 'react-native';
import { authorizedNotifications, channel } from './push';

export type VibrationLevel = 'warning' | 'urgent' | 'called';

export class NotificationService {
  async showLocalNotification(title: string, body: string, screen = 'queue-status', event?: string): Promise<void> {
    if (Platform.OS === 'web') return;
    try {
      const api = await authorizedNotifications(false);
      await api.scheduleNotificationAsync({
        content: { title, body, sound: 'default', data: event ? { screen, event } : { screen } },
        trigger: Platform.OS === 'android' ? { channelId: channel } : null,
      });
    } catch {
      if (AppState.currentState === 'active') Alert.alert(title, body);
    }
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

}

export const notificationService = new NotificationService();
