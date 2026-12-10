# Panduan Demo Modul 5 (Device Access) — MedicQ

| Fitur | Di mana | Disimpan ke |
|---|---|---|
| Lokasi (expo-location) | `hooks/useClinicLocation.ts`, `services/location.service.ts`, layar `(auth)/patient-visit-registration.tsx` | `registrations.checkin*` |
| Document picker (expo-document-picker) | `components/referral/ReferralPicker.tsx` | Storage `referrals` + `registrations.referral*` |
| Kamera (expo-camera) | `components/device/CameraCaptureModal.tsx` (dipakai ReferralPicker dan `(auth)/complete-profile.tsx`) | KTP: tidak disimpan (hanya OCR); rujukan: Storage |
| Upload / signed URL | `services/referral.service.ts` | bucket `referrals` |
| Petugas melihat data | `(staff)/patient-detail.tsx` kartu "Data Kunjungan" | baca `registrations` + signed URL |
| Library lain | haptics (`notification.service.ts`), network (`useNetworkStatus.ts`), image-picker (galeri KTP) | — |

## Permintaan modifikasi yang mungkin
| Permintaan | Ubah di |
|---|---|
| Radius / titik puskesmas | `constants/clinic.ts` |
| Batas ukuran / format rujukan | `services/referral.service.ts` → `REFERRAL_MAX_BYTES`, `REFERRAL_MIME` (samakan dengan bucket di SQL) |
| Wajibkan surat rujukan | `patient-visit-registration.tsx` → blok `handleSubmit`, tolak bila `referral` null |
| Banyak lampiran | `ReferralPicker.tsx` → `multiple: true`, state array, upload satu per satu |
| Mulai dari kamera depan | `CameraCaptureModal.tsx` → `useState<CameraType>('front')` |
| Tampilkan akurasi di kartu petugas | `patient-detail.tsx` → pakai `registration.checkinAccuracy` |
| Ganti pola getar | `notification.service.ts` → `vibrate()` |

Jalankan dulu `supabase/modul5-device-access.sql` (lihat `docs/SUPABASE_SETUP.md`).
