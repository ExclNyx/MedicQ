import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthScreen } from "@/components/ui/AuthScreen";
import { FormField } from "@/components/ui/FormField";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useAuthStore } from "@/hooks/useAuthStore";
import { useColors } from "@/hooks/useMedicQTheme";
import { authService } from "@/services/auth.service";
import { patientService } from "@/services/patient.service";
import type { PatientModel } from "@/types";

type Errors = Partial<Record<"fullName" | "address" | "phone", string>>;

function validate(values: { fullName: string; address: string; phone: string }): Errors {
  const errors: Errors = {};
  if (values.fullName.trim().length < 3) errors.fullName = "Isi nama lengkap sesuai KTP.";
  if (values.address.trim().length < 5) errors.address = "Isi alamat dengan lengkap.";
  if (!/^(\+62|62|0)8\d{8,11}$/.test(values.phone.replace(/[\s-]/g, ""))) {
    errors.phone = "Nomor HP tidak valid. Contoh: 081234567890.";
  }
  return errors;
}

/** PRD F-P08 — pasien dapat mengganti data profilnya. */
export default function EditProfileScreen() {
  const c = useColors();
  const user = useAuthStore((state) => state.user);

  const [profile, setProfile] = useState<PatientModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [values, setValues] = useState({ fullName: "", address: "", phone: "" });

  const uid = authService.getCurrentUser()?.uid ?? user?.uid;

  useEffect(() => {
    let active = true;

    const load = async () => {
      if (!uid) {
        setFormError("Sesi pengguna tidak ditemukan. Silakan masuk lagi.");
        setLoading(false);
        return;
      }
      try {
        const data = await patientService.getProfile(uid);
        if (!active) return;
        if (!data) {
          router.replace("/(auth)/complete-profile");
          return;
        }
        setProfile(data);
        setValues({ fullName: data.fullName, address: data.address, phone: data.phoneNumber });
      } catch {
        if (active) setFormError("Data profil tidak dapat dimuat. Periksa koneksi internet.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [uid]);

  const setValue = (field: keyof typeof values, text: string) => {
    setValues((prev) => ({ ...prev, [field]: text }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setFormError(null);
  };

  const handleSave = async () => {
    if (saving || !uid) return;

    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    setFormError(null);
    try {
      await patientService.updateContactProfile(uid, {
        fullName: values.fullName,
        address: values.address,
        phoneNumber: values.phone,
      });

      const current = useAuthStore.getState().user;
      if (current) useAuthStore.getState().setUser({ ...current, displayName: values.fullName.trim() });

      router.back();
    } catch {
      setFormError("Data gagal disimpan. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthScreen
      title="Ubah Profil"
      subtitle="Perbarui nama, alamat, dan nomor HP Anda."
      onBack={() => router.back()}
      error={formError}
    >
      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      ) : profile ? (
        <>
          <FormField
            label="Nama Lengkap"
            value={values.fullName}
            onChangeText={(text) => setValue("fullName", text)}
            error={errors.fullName}
            autoCapitalize="words"
          />
          <FormField
            label="Alamat"
            value={values.address}
            onChangeText={(text) => setValue("address", text)}
            error={errors.address}
            multiline
          />
          <FormField
            label="Nomor HP"
            value={values.phone}
            onChangeText={(text) => setValue("phone", text)}
            error={errors.phone}
            keyboardType="phone-pad"
          />

          <View style={[styles.lockedBox, { backgroundColor: c.surfaceSoft, borderColor: c.outlineVariant }]}>
            <Text style={[styles.lockedTitle, { color: c.onSurface }]}>NIK dan tanggal lahir</Text>
            <Text style={[styles.lockedText, { color: c.onSurfaceVariant }]}>
              NIK {patientService.maskNik(profile.nik)} tidak dapat diubah sendiri karena dipakai untuk
              verifikasi identitas. Hubungi petugas bila ada kesalahan.
            </Text>
          </View>

          <PrimaryButton label="SIMPAN" onPress={handleSave} loading={saving} />
        </>
      ) : null}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  loader: { paddingVertical: 40, alignItems: "center" },
  lockedBox: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 16, gap: 4 },
  lockedTitle: { fontSize: 13, fontWeight: "700" },
  lockedText: { fontSize: 12, lineHeight: 18 },
});
