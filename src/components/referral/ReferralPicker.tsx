/*
=========================================
TABLE OF CONTENTS
1.1 IMPORTS SECTION
1.2 EXPORT DEFAULT FUNCTION (ReferralPicker)
    2.1 STATE SECTION
    2.2 FUNCTION SECTION   -> pickDocument(), onPhoto()
    2.3 MAIN RENDER SECTION
1.3 STYLESHEET SECTION
=========================================
*/

// 1.1 IMPORTS SECTION
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import {
  CameraCaptureModal,
  type CapturedPhoto,
} from "@/components/device/CameraCaptureModal";
import { OutlineButton } from "@/components/ui/OutlineButton";
import { useColors } from "@/hooks/useMedicQTheme";
import {
  REFERRAL_MIME,
  guessMime,
  validateReferral,
  type ReferralFile,
} from "@/services/referral.service";

type Props = {
  value: ReferralFile | null;
  onChange: (file: ReferralFile | null) => void;
  disabled?: boolean;
};

const sizeText = (size: number | null) =>
  size ? `${(size / 1024).toFixed(0)} KB` : "ukuran dicek saat upload";

export function ReferralPicker({ value, onChange, disabled }: Props) {
  const c = useColors();

  // 2.1 STATE SECTION
  const [cameraOpen, setCameraOpen] = useState(false);

  // 2.2 FUNCTION SECTION
  async function pickDocument() {
    // Picker sistem tidak membutuhkan permission. Hasil = union: Canceled | Success.
    const result = await DocumentPicker.getDocumentAsync({
      type: REFERRAL_MIME,
      multiple: false,
      copyToCacheDirectory: true,
    });
    if (result.canceled) return; // dibatalkan: berkas lama tetap
    const asset = result.assets[0]; // assets berupa array; multiple:false -> indeks 0
    const file: ReferralFile = {
      uri: asset.uri,
      name: asset.name,
      mimeType: guessMime(asset.name, asset.mimeType),
      size: asset.size ?? null,
    };
    const error = validateReferral(file);
    if (error) {
      Alert.alert("Berkas tidak dapat dipakai", error);
      return;
    }
    onChange(file);
  }

  function onPhoto(photo: CapturedPhoto) {
    setCameraOpen(false);
    onChange({
      uri: photo.uri,
      name: `rujukan-${Date.now()}.jpg`,
      mimeType: photo.mimeType,
      size: null,
    });
  }

  // 2.3 MAIN RENDER SECTION
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.cardBorder },
      ]}
    >
      <Text style={[styles.title, { color: c.onSurface }]}>
        Surat rujukan (opsional)
      </Text>
      <Text style={[styles.desc, { color: c.onSurfaceVariant }]}>
        Punya rujukan dari klinik atau dokter? Lampirkan agar petugas dapat
        memeriksanya. PDF atau foto, maks. 5 MB.
      </Text>

      {value ? (
        <View style={[styles.file, { backgroundColor: c.surfaceSoft }]}>
          <Ionicons
            name={
              value.mimeType === "application/pdf"
                ? "document-text-outline"
                : "image-outline"
            }
            size={22}
            color={c.primary}
          />
          <View style={styles.flex}>
            <Text
              style={{ color: c.onSurface, fontWeight: "700" }}
              numberOfLines={1}
            >
              {value.name}
            </Text>
            <Text style={{ color: c.onSurfaceVariant, fontSize: 12 }}>
              {value.mimeType} · {sizeText(value.size)}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.row}>
        <View style={styles.flex}>
          <OutlineButton
            label={value ? "Ganti File" : "Pilih File"}
            icon="folder-open-outline"
            onPress={pickDocument}
            disabled={disabled}
          />
        </View>
        <View style={styles.flex}>
          <OutlineButton
            label="Foto"
            icon="camera-outline"
            onPress={() => setCameraOpen(true)}
            disabled={disabled}
          />
        </View>
      </View>
      {value ? (
        <OutlineButton
          label="Hapus Lampiran"
          icon="trash-outline"
          tone="danger"
          onPress={() => onChange(null)}
          disabled={disabled}
        />
      ) : null}

      <CameraCaptureModal
        visible={cameraOpen}
        title="Foto Surat Rujukan"
        hint="Pastikan tulisan terbaca jelas."
        onClose={() => setCameraOpen(false)}
        onCapture={onPhoto}
      />
    </View>
  );
}

// 1.3 STYLESHEET SECTION
const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 20, borderWidth: 1, gap: 12 },
  title: { fontSize: 16, fontWeight: "700" },
  desc: { fontSize: 12, lineHeight: 18 },
  file: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    padding: 12,
  },
  row: { flexDirection: "row", gap: 10 },
  flex: { flex: 1 },
});
