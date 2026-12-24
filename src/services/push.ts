import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";
import { supabase } from "@/lib/supabase";

export const channel = "medicq";
type Notifications = typeof import("expo-notifications");
let loading: Promise<Notifications | null> | undefined;
let lastCall: string | undefined;

// Realtime dan Expo Push bisa melaporkan panggilan yang sama dalam urutan berbeda.
export function rememberCall(event: unknown) {
  if (typeof event !== "string" || !event.startsWith("called_")) return false;
  const duplicate = event === lastCall;
  lastCall = event;
  return duplicate;
}

// Jangan memuat API native saat prerender web atau memblokir aplikasi pada build lama.
export function nativeNotifications() {
  if (Platform.OS === "web") return Promise.resolve(null);
  return loading ??= import("expo-notifications").then((api) => {
    api.setNotificationHandler({
      handleNotification: async notification => {
        const show = !rememberCall(notification.request.content.data?.event);
        return {
          shouldShowBanner: show, shouldShowList: show,
          shouldPlaySound: show, shouldSetBadge: false,
        };
      },
    });
    return api;
  }).catch(() => null);
}

export async function authorizedNotifications(request = true) {
  const api = await nativeNotifications();
  if (!api) throw new Error("Gunakan aplikasi Android atau iOS dengan dukungan notifikasi.");
  if (Platform.OS === "android") {
    await api.setNotificationChannelAsync(channel, {
      name: "Antrean dan pengingat", importance: api.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250], sound: "default",
    });
  }
  let permission = await api.getPermissionsAsync();
  if (!permission.granted && request && permission.canAskAgain) {
    permission = await api.requestPermissionsAsync();
  }
  if (!permission.granted) throw new Error("Aktifkan izin notifikasi MedicQ di pengaturan perangkat.");
  return api;
}

export async function scheduleReminder(uid: string, daily?: { hour: number; minute: number }) {
  const api = await authorizedNotifications();
  return api.scheduleNotificationAsync({
    content: {
      title: "Pengingat MedicQ",
      body: daily ? "Waktunya memeriksa agenda kesehatan Anda." : "Periksa status antrean Anda.",
      sound: "default",
      data: { owner: uid, screen: daily ? "home" : "queue-status",
        reminder: daily ? [daily.hour, daily.minute].map(n => String(n).padStart(2,"0")).join(":") : "5 detik" },
    },
    trigger: daily
      ? { type: api.SchedulableTriggerInputTypes.DAILY, ...daily, channelId: channel }
      : { type: api.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, repeats: false, channelId: channel },
  });
}

export async function reminders(uid: string) {
  const api = await nativeNotifications();
  if (!api) return [];
  const pending = await api.getAllScheduledNotificationsAsync();
  return pending.filter(({content}) => content.data?.owner === uid && content.data.reminder);
}

export async function cancelReminder(id: string) {
  const api = await nativeNotifications();
  if (!api) throw new Error("Notifikasi tidak tersedia.");
  await api.cancelScheduledNotificationAsync(id);
}

export async function registerPush() {
  if (!Device.isDevice) throw new Error("Gunakan ponsel fisik untuk mendaftarkan push.");
  if (Constants.executionEnvironment === "storeClient" && Platform.OS === "android") {
    throw new Error("Push Android memerlukan build MedicQ. Pengingat lokal tetap bisa dicoba di Expo Go.");
  }
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) throw new Error("Hubungkan MedicQ dengan proyek EAS lalu buka ulang aplikasi.");
  const api = await authorizedNotifications();
  const { data: token } = await api.getExpoPushTokenAsync({ projectId });
  const { error } = await supabase.rpc("medicq_register_push", { device_token: token });
  return { token, saved: !error };
}

export async function testRemotePush(token: string) {
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      to: token, title: "MedicQ", body: "Uji push berhasil diterima. Ketuk untuk membuka pengaturan notifikasi.",
      channelId: channel, sound: "default", data: { screen: "notifications" },
    }),
  });
  const result = await response.json();
  const ticket = Array.isArray(result.data) ? result.data[0] : result.data;
  if (!response.ok || ticket?.status !== "ok") throw new Error("Expo menolak push. Periksa token dan kredensial build.");
  return ticket.id as string;
}
