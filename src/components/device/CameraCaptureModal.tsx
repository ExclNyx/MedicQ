/*
=========================================
TABLE OF CONTENTS
1.1 IMPORTS SECTION
1.2 EXPORT DEFAULT FUNCTION (CameraCaptureModal)
    2.1 STATE SECTION
    2.2 FUNCTION SECTION   -> toggleFacing(), takePhoto()
    2.3 CONDITIONAL RENDERING (izin kamera)
    2.4 MAIN RENDERING     (CameraView + kontrol)
1.3 STYLESHEET SECTION
=========================================
*/

// 1.1 IMPORTS SECTION
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Alert, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useColors } from '@/hooks/useMedicQTheme';

export type CapturedPhoto = { uri: string; mimeType: string };
type Props = { visible: boolean; title: string; hint?: string; onClose: () => void; onCapture: (photo: CapturedPhoto) => void };

/** Kamera layar penuh yang dipakai ulang: scan KTP (complete-profile) dan foto surat rujukan. */
export function CameraCaptureModal({ visible, title, hint, onClose, onCapture }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();

  // 2.1 STATE SECTION
  const [permission, requestPermission] = useCameraPermissions(); // null = masih memuat
  const [facing, setFacing] = useState<CameraType>('back');
  const [busy, setBusy] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  // 2.2 FUNCTION SECTION
  const toggleFacing = () => setFacing((prev) => (prev === 'back' ? 'front' : 'back'));

  async function takePhoto() {
    if (busy) return;
    setBusy(true);
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 0.8 });
      if (!photo) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onCapture({ uri: photo.uri, mimeType: 'image/jpeg' });
    } catch (e: any) {
      Alert.alert('Gagal', e?.message || 'Foto tidak dapat diambil.');
    } finally {
      setBusy(false);
    }
  }

  // 2.3 CONDITIONAL RENDERING
  const gate = !permission ? (
    <Text style={{ color: c.onSurface }}>Memeriksa izin kamera…</Text>
  ) : !permission.granted ? (
    <View style={styles.gate}>
      <Text style={[styles.gateText, { color: c.onSurface }]}>MedicQ membutuhkan akses kamera untuk fitur ini.</Text>
      <PrimaryButton label="Izinkan Kamera" onPress={requestPermission} />
    </View>
  ) : null;

  // 2.4 MAIN RENDERING
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: c.background, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={[styles.title, { color: c.onSurface }]}>{title}</Text>
            {hint ? <Text style={{ color: c.onSurfaceVariant, fontSize: 12 }}>{hint}</Text> : null}
          </View>
          <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Tutup kamera" hitSlop={12}>
            <Ionicons name="close" size={26} color={c.onSurface} />
          </TouchableOpacity>
        </View>

        {gate ?? (
          <>
            {/* flex: 1 wajib — tanpa ukuran, CameraView ter-render tetapi layar terlihat kosong */}
            <CameraView ref={cameraRef} style={styles.camera} facing={facing} />
            <View style={styles.controls}>
              <TouchableOpacity onPress={toggleFacing} style={[styles.flip, { borderColor: c.primary }]} accessibilityRole="button" accessibilityLabel="Ganti kamera depan atau belakang">
                <Ionicons name="camera-reverse-outline" size={26} color={c.primary} />
              </TouchableOpacity>
              <View style={styles.flex}>
                <PrimaryButton label="Ambil Foto" onPress={takePhoto} loading={busy} />
              </View>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

// 1.3 STYLESHEET SECTION
const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16, gap: 12 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  camera: { flex: 1, borderRadius: 20, overflow: 'hidden' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flip: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  gate: { flex: 1, justifyContent: 'center', gap: 16 },
  gateText: { textAlign: 'center', fontSize: 14 },
});
