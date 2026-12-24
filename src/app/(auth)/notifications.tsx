import { Redirect, router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator, AppState, Platform, ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { OutlineButton } from "@/components/ui/OutlineButton";
import { useAuthStore } from "@/hooks/useAuthStore";
import { useColors } from "@/hooks/useMedicQTheme";
import { useNotificationEvents } from "@/hooks/useNotificationRouting";
import { notificationService } from "@/services/notification.service";
import {
  authorizedNotifications, cancelReminder, nativeNotifications, registerPush,
  reminders, scheduleReminder, testRemotePush,
} from "@/services/push";

export default function NotificationsScreen() {
  const user = useAuthStore(s => s.user);
  const ready = useAuthStore(s => s.isInitialized);
  if (!ready) return <ActivityIndicator />;
  if (user?.role !== "patient") return <Redirect href="/" />;
  return <Settings key={user.uid} uid={user.uid} />;
}

function Settings({ uid }: { uid: string }) {
  const c = useColors();
  const received = useNotificationEvents(s => s.received);
  const [time, setTime] = useState("08:00");
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState<Awaited<ReturnType<typeof reminders>>>([]);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const title = [styles.title, { color: c.onSurface }];
  const body = [styles.body, { color: c.onSurfaceVariant }];
  const card = [styles.card, { backgroundColor: c.surface }];

  const refresh = useCallback(async () => {
    const api = await nativeNotifications();
    setEnabled(Boolean((await api?.getPermissionsAsync())?.granted));
    setPending(await reminders(uid));
  }, [uid]);

  useEffect(() => {
    const update = () => refresh().catch(() => setMessage("Status notifikasi tidak tersedia."));
    void update();
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") void update();
    });
    return () => sub.remove();
  }, [refresh, received]);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      setMessage(await action());
      await refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Coba lagi setelah memeriksa koneksi.");
    } finally {
      setBusy(false);
    }
  }

  const button = (label: string, action: () => Promise<string>) => (
    <OutlineButton label={label} disabled={busy} onPress={() => void run(action)} />
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={[title, { fontSize: 25 }]}>Notifikasi dan pengingat</Text>
        <Text style={body}>Izin perangkat {enabled ? "aktif" : "belum aktif"}</Text>
        {Platform.OS === "web" ? <Text style={body}>Buka MedicQ di Android atau iOS untuk mengatur notifikasi.</Text> : <>
          <View style={card}>
            <Text style={title}>Pengingat lokal</Text>
            {button(enabled ? "Kirim notifikasi sekarang" : "Izinkan dan uji notifikasi", async () => {
              await authorizedNotifications();
              await notificationService.showLocalNotification("MedicQ", "Notifikasi lokal aktif.", "notifications");
              return "Periksa panel notifikasi perangkat.";
            })}
            {button("Ingatkan dalam 5 detik", async () => {
              await scheduleReminder(uid);
              return "Pengingat akan membuka status antrean.";
            })}
            <Text style={body}>Jam pengingat harian (HH:MM, waktu perangkat)</Text>
            <TextInput style={[styles.input, { color: c.onSurface, borderColor: c.onSurfaceVariant }]}
              accessibilityLabel="Jam dan menit pengingat harian" value={time} maxLength={5}
              onChangeText={setTime} placeholder="08:00" placeholderTextColor={c.onSurfaceVariant} />
            {button("Jadwalkan setiap hari", async () => {
              if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Masukkan jam antara 00:00 dan 23:59.");
              if (pending.some(item => item.content.data?.reminder === time)) throw new Error("Jam ini sudah dijadwalkan.");
              const [hour, minute] = time.split(":").map(Number);
              await scheduleReminder(uid, { hour, minute });
              return "Pengingat harian aktif pukul " + time + ".";
            })}
            {pending.map(item => {
              const label = String(item.content.data?.reminder);
              return <OutlineButton key={item.identifier} tone="danger" disabled={busy}
                label={"Batalkan pengingat " + label}
                onPress={() => void run(async () => {
                  await cancelReminder(item.identifier);
                  return "Pengingat dibatalkan.";
                })} />;
            })}
          </View>
          <View style={card}>
            <Text style={title}>Panggilan antrean</Text>
            <Text style={body}>Daftarkan perangkat agar petugas bisa mengirim pemberitahuan saat giliran Anda tiba.</Text>
            {button("Daftarkan perangkat", async () => {
              const result = await registerPush();
              setToken(result.token);
              if (!result.saved) throw new Error("Token tersedia untuk uji Expo, tetapi belum tersimpan di Supabase. Cek migrasi dan koneksi.");
              return "Perangkat terdaftar di Supabase.";
            })}
            {token ? <>
              <Text style={body}>Tekan lama untuk menyalin token ke Expo Push Tool. Jaga kerahasiaannya.</Text>
              <Text selectable style={{ color: c.onSurface }}>{token}</Text>
              {button("Kirim push uji ke HP ini", async () =>
                "Expo menerima permintaan. Periksa HP Anda. ID tiket " + await testRemotePush(token))}
            </> : null}
            <Text style={body}>{received ? "Notifikasi diterima saat aplikasi aktif pukul " +
              new Date(received).toLocaleTimeString("id-ID") : "Belum ada notifikasi saat aplikasi aktif."}</Text>
          </View>
        </>}
        <OutlineButton label="Kembali" icon="arrow-back" onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/")} />
      </ScrollView>
      {busy ? <ActivityIndicator color={c.primary} style={styles.feedback} /> : message ?
        <Text accessibilityLiveRegion="polite" style={[styles.feedback, { color: failed ? c.error : c.primary }]}>{message}</Text> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14 },
  title: { fontSize: 18, fontWeight: "700" },
  body: { fontSize: 14, lineHeight: 21 },
  card: { padding: 16, gap: 12, borderRadius: 18 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, fontSize: 18 },
  feedback: { padding: 14, textAlign: "center" },
});
