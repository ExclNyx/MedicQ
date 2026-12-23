import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { doc, updateDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { Collections, db } from '@/services/firebase';

type NotificationsModule = typeof import('expo-notifications');

export type PushResult =
  | { status: 'registered' }
  | { status: 'denied' | 'unavailable' | 'error'; message: string };

let cached: NotificationsModule | null | undefined;

/** Modul expo-notifications, atau null bila tidak tersedia (web / Expo Go). */
export function getNotifications(): NotificationsModule | null {
  if (cached !== undefined) return cached;
  if (Platform.OS === 'web' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- hindari pemuatan modul native di Expo Go
    const N: NotificationsModule = require('expo-notifications');
    // Kondisi foreground: notifikasi tetap tampil sebagai banner.
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    cached = N;
  } catch {
    cached = null;
  }
  return cached;
}

export async function registerDevice(uid: string): Promise<PushResult> {
  const N = getNotifications();
  if (!N) {
    return { status: 'unavailable', message: 'Notifikasi tidak tersedia di perangkat ini.' };
  }
  if (!Device.isDevice) {
    return { status: 'unavailable', message: 'Aktifkan notifikasi dari ponsel Anda.' };
  }
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      return { status: 'error', message: 'Layanan notifikasi belum tersedia. Pantau antrean di aplikasi.' };
    }
    const { data: token } = await N.getExpoPushTokenAsync({ projectId });
    await updateDoc(doc(db, Collections.USERS, uid), { pushToken: token });
    return { status: 'registered' };
  } catch {
    return { status: 'error', message: 'Pendaftaran notifikasi gagal. Periksa koneksi dan coba lagi.' };
  }
}
