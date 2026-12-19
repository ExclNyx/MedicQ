import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { doc, updateDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { Collections, db } from '@/services/firebase';

/**
 * Week 11 — Push Notification (Expo Push Service).
 *
 *  Task 01  registerDevice()      izin -> Expo Push Token -> disimpan di users/{uid}.pushToken
 *  Task 02  sendPush()            kirim pesan uji ke perangkat sendiri (tombol di PushCard)
 *           Push "Giliran Anda" dikirim SERVER: functions/index.js -> notifyQueueCalled
 *  Task 03  usePushNavigation()   (hooks/usePushNavigation.ts) tap notifikasi -> buka halaman
 *
 * expo-notifications dimuat LAZY lewat require(): di Expo Go / web modul native-nya
 * tidak ada, jadi require gagal dan fitur ini nonaktif tanpa membuat aplikasi crash.
 * Push token hanya bisa didapat di development build pada perangkat fisik.
 *
 */
type NotificationsModule = typeof import('expo-notifications');

export type PushResult =
  | { status: 'registered'; token: string }
  | { status: 'denied' | 'unavailable' | 'error'; message: string };

export type PushMessage = {
  title: string;
  body: string;
  /** Payload tambahan, mis. { screen: 'queue-status' } untuk deep link. */
  data?: Record<string, string>;
};

const CHANNEL_ID = 'queue';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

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

/** Task 01: minta izin, ambil Expo Push Token, simpan ke profil pengguna. */
export async function registerDevice(uid: string): Promise<PushResult> {
  const N = getNotifications();
  if (!N) {
    return { status: 'unavailable', message: 'Push notification butuh development build (tidak jalan di Expo Go atau web).' };
  }
  if (!Device.isDevice) {
    return { status: 'unavailable', message: 'Push token hanya bisa didapat di perangkat fisik.' };
  }
  try {
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Antrean',
        importance: N.AndroidImportance.HIGH,
      });
    }
    let { status } = await N.getPermissionsAsync();
    if (status !== 'granted') status = (await N.requestPermissionsAsync()).status;
    if (status !== 'granted') {
      return { status: 'denied', message: 'Izin notifikasi ditolak. Aktifkan di pengaturan HP.' };
    }

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      return { status: 'error', message: 'projectId EAS belum ada. Jalankan "eas init" di folder proyek.' };
    }
    const { data: token } = await N.getExpoPushTokenAsync({ projectId });
    await updateDoc(doc(db, Collections.USERS, uid), { pushToken: token });
    return { status: 'registered', token };
  } catch {
    return { status: 'error', message: 'Pendaftaran notifikasi gagal. Periksa koneksi dan coba lagi.' };
  }
}

/** Task 02: kirim satu pesan ke perangkat bertoken `token`. */
export async function sendPush(token: string, message: PushMessage): Promise<void> {
  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: token, sound: 'default', channelId: CHANNEL_ID, ...message }),
  });
  const json = await res.json();
  const ticket = Array.isArray(json?.data) ? json.data[0] : json?.data;
  if (!res.ok || ticket?.status === 'error') {
    throw new Error(ticket?.message ?? 'Expo Push Service menolak pesan.');
  }
}
