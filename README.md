# MedicQ — Sistem Antrean Digital Puskesmas

Aplikasi mobile berbasis **Expo + Expo Router + TypeScript + Zustand + Supabase Auth + PostgreSQL + Supabase Realtime**. Struktur folder dan nama service/repository MedicQ dipertahankan; lapisan akses data menggunakan Supabase.

## Persiapan Supabase

1. Salin `.env.example` menjadi `.env`.
2. Isi `EXPO_PUBLIC_SUPABASE_URL` dan `EXPO_PUBLIC_SUPABASE_ANON_KEY` dari Supabase Dashboard → Project Settings → API.
3. Jalankan seluruh `supabase/schema.sql` melalui Supabase Dashboard → SQL Editor.
4. Ikuti `docs/SUPABASE_SETUP.md` untuk konfigurasi Auth, role akun petugas/admin, dan pengujian RLS.

Jangan menaruh `service_role` key atau password di source code. `.env` tidak boleh di-commit.

## Jalankan aplikasi

```bash
npm install
npx expo start -c
```

Project ini berada pada Expo SDK 58. Pertahankan versi dependency yang ada terlebih dahulu; setelah aplikasi berjalan, cek kompatibilitas package dengan `npx expo install --check`.

## Struktur kode

- `src/lib/supabase.ts`: singleton Supabase client dan adapter storage sesi; Android/iOS memakai `expo-secure-store`.
- `src/hooks/useAuth.tsx`: `AuthProvider`, pemulihan sesi, serta subscription `supabase.auth.onAuthStateChange()`.
- `src/app/_layout.tsx`: route guard berbasis Expo Router `useSegments()`.
- `src/services/auth.service.ts`: sign up, sign in, sign out.
- `src/services/user.repository.ts`: profil dan role akun pada tabel `users`.
- `src/services/patient.repository.ts`: CRUD pasien.
- `src/services/registration.repository.ts`: data dan listener pendaftaran.
- `src/services/queue.repository.ts`: data antrean, layanan, dan Supabase Realtime.
- `src/services/queue.service.ts`: aturan bisnis pemanggilan, antrean berikutnya, skip, dan penyelesaian antrean.
- `supabase/schema.sql`: tabel PostgreSQL, trigger, RPC penomoran atomik, Realtime, dan RLS.

Struktur `src/app`, `src/hooks`, `src/services`, dan route berdasarkan role tetap dipertahankan agar perubahan aplikasi tidak perlu dimulai dari awal.

## Fitur Modul 4

- Secure token storage melalui adapter `expo-secure-store`.
- Supabase Auth: sign up, sign in, sign out, dan loading/error state.
- Global AuthContext dengan pemulihan sesi dan subscription perubahan sesi.
- Navigation guard untuk area pasien, petugas, dan admin.
- Operasi CRUD ke PostgreSQL serta pembaruan antrean real-time.
- Row Level Security: pasien hanya membaca data dirinya, petugas/admin mengakses operasional sesuai role.
- `queue_public` berisi ringkasan antrean tanpa identitas pasien untuk kebutuhan posisi antrean pasien dan papan TV publik.

Layar `/(auth)/demo` berisi pengujian SecureStore dan Cloud Bridge untuk Codelab 1–2.

## Catatan migrasi data

Migrasi kode ke Supabase **tidak otomatis menyalin data lama** dari Firebase/Firestore. `supabase/schema.sql` membuat skema baru dan data awal poli. Jika data lama masih dibutuhkan, ekspor dari sistem lama dan impor ke tabel Supabase yang sesuai sebelum sumber data lama dimatikan. Jangan menghapus project/database lama sebelum data penting diverifikasi.
