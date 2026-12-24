import { AuthScreen } from "@/components/ui/AuthScreen";
import { DatePickerField } from "@/components/ui/DatePickerField";
import { FormField } from "@/components/ui/FormField";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useColors } from "@/hooks/useMedicQTheme";
import type { Gender } from "@/types";
import { router } from "expo-router";
import { useRef, useState, type RefObject } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type TextInputInstance,
} from "react-native";

import { useAuthStore } from "@/hooks/useAuthStore";
import { patientService } from "@/services/patient.service";

type Field = "nik" | "fullName" | "dob" | "gender" | "address" | "phone";
type Values = {
  nik: string;
  fullName: string;
  dob: string;
  address: string;
  phone: string;
};
type Errors = Partial<Record<Field, string>>;

/** Field TextInput yang bisa di-focus via keyboard (TTL pakai kalender, bukan keyboard). */
const TEXT_FIELDS: Exclude<Field, "gender" | "dob">[] = [
  "nik",
  "fullName",
  "address",
  "phone",
];

const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "male", label: "Laki-laki" },
  { value: "female", label: "Perempuan" },
];

/** Ubah "DD-MM-YYYY" menjadi Date; null kalau tanggalnya tidak valid. */
function parseDob(value: string): Date | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);

  const isRealDate =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
  if (!isRealDate || year < 1900 || date > new Date()) return null;
  return date;
}

function validate(values: Values, gender: Gender | null): Errors {
  const errors: Errors = {};
  if (!/^\d{16}$/.test(values.nik)) {
    errors.nik = "NIK harus 16 digit angka.";
  }
  if (values.fullName.trim().length < 3) {
    errors.fullName = "Isi nama lengkap sesuai KTP.";
  }
  if (!parseDob(values.dob)) {
    errors.dob = "Tanggal lahir belum dipilih.";
  }
  if (!gender) {
    errors.gender = "Pilih jenis kelamin.";
  }
  if (values.address.trim().length < 5) {
    errors.address = "Isi alamat dengan lengkap.";
  }
  if (!/^(\+62|62|0)8\d{8,11}$/.test(values.phone.replace(/[\s-]/g, ""))) {
    errors.phone = "Nomor HP tidak valid. Contoh: 081234567890.";
  }
  return errors;
}

export default function CompleteProfileScreen() {
  const c = useColors();
  const nikRef = useRef<TextInputInstance>(null);
  const nameRef = useRef<TextInputInstance>(null);
  const addressRef = useRef<TextInputInstance>(null);
  const phoneRef = useRef<TextInputInstance>(null);

  const fieldRefs: Record<
    Exclude<Field, "gender" | "dob">,
    RefObject<TextInputInstance | null>
  > = {
    nik: nikRef,
    fullName: nameRef,
    address: addressRef,
    phone: phoneRef,
  };

  const [values, setValues] = useState<Values>({
    nik: "",
    fullName: "",
    dob: "",
    address: "",
    phone: "",
  });
  const [gender, setGender] = useState<Gender | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const setValue = (field: keyof Values, text: string) => {
    setValues((prev) => ({ ...prev, [field]: text }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setFormError(null);
  };

  const handleDobChange = (date: Date) => {
    const d = String(date.getDate()).padStart(2, "0");
    const m = String(date.getMonth() + 1).padStart(2, "0");
    setValue("dob", `${d}-${m}-${date.getFullYear()}`);
  };

  const focusFirstError = (found: Errors) => {
    for (const field of TEXT_FIELDS) {
      if (found[field]) {
        fieldRefs[field].current?.focus();
        return;
      }
    }
  };

  const authStore = useAuthStore();
  const handleSubmit = async () => {
    if (loading) return;

    const found = validate(values, gender);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) {
      focusFirstError(found);
      return;
    }

    // UID session Supabase disinkronkan ke AuthContext/Zustand.
    const uid = authStore.user?.uid;

    if (!uid) {
      setFormError("Sesi pengguna tidak ditemukan. Silakan kembali ke login.");
      return;
    }

    setLoading(true);
    try {
      await patientService.createOrUpdateProfile(uid, {
        nik: values.nik,
        fullName: values.fullName,
        dateOfBirth: parseDob(values.dob)!,
        gender: gender!,
        address: values.address,
        phoneNumber: values.phone,
      });
      router.replace("/(auth)/patient-access");
    } catch {
      setFormError("Data gagal disimpan. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen
      title="Lengkapi Data Diri"
      subtitle="Data ini dipakai petugas untuk memverifikasi identitas Anda."
      step={{ current: 2, total: 2 }}
      error={formError}
    >
      <FormField
        ref={nikRef}
        label="NIK"
        value={values.nik}
        onChangeText={(text) => setValue("nik", text.replace(/\D/g, ""))}
        error={errors.nik}
        hint="16 digit, sesuai KTP."
        placeholder="3374xxxxxxxxxxxx"
        keyboardType="number-pad"
        maxLength={16}
        returnKeyType="next"
        onSubmitEditing={() => nameRef.current?.focus()}
        editable={!loading}
      />

      <FormField
        ref={nameRef}
        label="Nama Lengkap"
        value={values.fullName}
        onChangeText={(text) => setValue("fullName", text)}
        error={errors.fullName}
        hint="Sesuai KTP."
        placeholder="Nama lengkap"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={() => addressRef.current?.focus()}
        editable={!loading}
      />

      <DatePickerField
        label="Tanggal Lahir"
        value={values.dob}
        onChange={handleDobChange}
        error={errors.dob}
        hint="Ketuk untuk memilih tanggal sesuai KTP."
        disabled={loading}
      />

      <View style={styles.group}>
        <Text style={[styles.groupLabel, { color: c.onSurfaceVariant }]}>
          Jenis Kelamin
        </Text>
        <View style={styles.genderRow} accessibilityRole="radiogroup">
          {GENDER_OPTIONS.map((option) => {
            const selected = gender === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[
                  styles.genderOption,
                  {
                    backgroundColor: c.surface,
                    borderColor: selected ? c.primary : c.outlineVariant,
                  },
                  selected && { backgroundColor: c.primaryContainer },
                ]}
                onPress={() => {
                  setGender(option.value);
                  setErrors((prev) => ({ ...prev, gender: undefined }));
                }}
                disabled={loading}
                activeOpacity={0.85}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
              >
                <View style={styles.genderRowInner}>
                  <View
                    style={[
                      styles.radio,
                      { borderColor: selected ? c.primary : c.outline },
                    ]}
                  >
                    {selected ? (
                      <View
                        style={[
                          styles.radioDot,
                          { backgroundColor: c.primary },
                        ]}
                      />
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.genderText,
                      {
                        color: selected
                          ? c.onPrimaryContainer
                          : c.onSurfaceVariant,
                      },
                    ]}
                  >
                    {option.label}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
        {errors.gender ? (
          <Text style={[styles.groupError, { color: c.error }]}>
            {errors.gender}
          </Text>
        ) : null}
      </View>

      <FormField
        ref={addressRef}
        label="Alamat"
        value={values.address}
        onChangeText={(text) => setValue("address", text)}
        error={errors.address}
        placeholder="Jalan, RT/RW, kelurahan, kecamatan"
        multiline
        autoCapitalize="sentences"
        editable={!loading}
      />

      <FormField
        ref={phoneRef}
        label="Nomor HP"
        value={values.phone}
        onChangeText={(text) => setValue("phone", text)}
        error={errors.phone}
        placeholder="01234567890"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="done"
        onSubmitEditing={handleSubmit}
        editable={!loading}
      />

      <PrimaryButton
        label="Simpan Data Diri"
        onPress={handleSubmit}
        loading={loading}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  group: { marginBottom: 16 },
  groupLabel: { fontSize: 13, fontWeight: "600", marginBottom: 6 },
  groupError: { fontSize: 12, marginTop: 6 },
  genderRow: { flexDirection: "row", gap: 12 },
  genderOption: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  genderRowInner: { flexDirection: "row", alignItems: "center", gap: 8 },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  genderText: { fontSize: 14, fontWeight: "600" },
});
