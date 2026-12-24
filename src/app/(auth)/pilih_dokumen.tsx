import { getDocumentAsync } from "expo-document-picker";
import * as Haptics from "expo-haptics";
import { Alert, Button, View } from "react-native";
import { useAuthStore } from "@/hooks/useAuthStore";
import { uploadReferral } from "@/services/referral.service";

export default function PilihDokumen() {
  const user = useAuthStore((s) => s.user);

  async function pilih() {
    const izin = await new Promise<boolean>((selesai) =>
      Alert.alert(
        "Izin akses file",
        "MedicQ ingin membuka penyimpanan untuk memilih file. Izinkan?",
        [
          { text: "Tolak", style: "cancel", onPress: () => selesai(false) },
          { text: "Izinkan", onPress: () => selesai(true) },
        ],
        { onDismiss: () => selesai(false) },
      ),
    );
    if (!izin) return;
    const r = await getDocumentAsync({ copyToCacheDirectory: true });
    if (r.canceled || !user) return;
    const { uri, name, mimeType, size } = r.assets[0];
    try {
      await uploadReferral(user.uid, {
        uri,
        name,
        mimeType: mimeType ?? "",
        size: size ?? null,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("Berhasil", name);
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Gagal", e.message);
    }
  }

  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 20 }}>
      <Button title="Pilih & Unggah File" onPress={pilih} />
    </View>
  );
}
