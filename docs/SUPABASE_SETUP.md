# Setup Supabase MedicQ (Modul 4)

## 1. Siapkan project

1. Buat/pilih project Supabase milik kelompok.
2. Buka **Project Settings → API** dan salin Project URL serta publishable/anon key.
3. Salin `.env.example` menjadi `.env`, lalu isi `EXPO_PUBLIC_SUPABASE_URL` dan `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
4. Jangan menaruh `service_role` key di aplikasi Expo dan jangan commit `.env`.

## 2. Buat tabel dan keamanan

1. Buka **SQL Editor → New query** di Supabase Dashboard.
2. Jika project belum memiliki tabel MedicQ, salin seluruh isi `supabase/schema.sql`, lalu klik **Run**.
3. Buka **Table Editor**. Pastikan tabel `users`, `patients`, `services`, `registrations`, `queues`, `queue_counters`, dan `queue_public` muncul.

> **Penting untuk project Supabase yang sudah berisi tabel:** `CREATE TABLE IF NOT EXISTS` tidak mengubah kolom tabel yang sudah ada. Jangan langsung menjalankan schema ini pada tabel lama dengan struktur berbeda. Cocokkan kolom dan tipe datanya terlebih dahulu, atau kirim schema lama untuk disesuaikan agar data tidak tertimpa.
4. Buka setiap tabel dan periksa **RLS enabled**. SQL juga mengaktifkan Realtime untuk tabel yang dipakai listener aplikasi.
5. `services` otomatis diisi lima poli awal MedicQ.

`queue_public` hanya berisi nomor, poli, status, urutan, dan timestamp antrean. Tabel ini tidak berisi nama atau ID pasien. Tabel ringkasan ini dapat dibaca anon untuk papan TV di `/display`; data antrean lengkap tetap dilindungi RLS pada tabel `queues`.

## 3. Pengaturan Authentication

1. Buka **Authentication → Sign In / Providers → Email**.
2. Untuk tes lab sesuai Modul 4, matikan **Confirm email** lalu simpan. Untuk penggunaan nyata, sebaiknya aktifkan kembali konfirmasi email.
3. Buat akun lewat halaman Daftar aplikasi; trigger SQL akan membuat profil pada `public.users`.
4. Akun baru otomatis ber-role `patient`. Untuk memberi role petugas/admin pada akun demo, jalankan SQL berikut dengan email yang sesuai:

```sql
update public.users
set role = 'staff'
where email = 'email-petugas@example.com';

-- atau
update public.users
set role = 'admin'
where email = 'email-admin@example.com';
```

Jalankan perubahan role melalui SQL Editor sebagai pemilik project, bukan dari aplikasi pasien.

## 4. Jalankan aplikasi

```bash
npm install
npx expo start -c
```

Jika Expo sudah berjalan, hentikan terlebih dahulu dengan `Ctrl+C`, lalu jalankan kembali agar `.env` dibaca.

## 5. Alur verifikasi Modul 4

- **Secure token:** login, tutup/muat ulang aplikasi, pastikan sesi tetap pulih; logout harus menghapus sesi. Supabase client menggunakan adapter `expo-secure-store` di Android/iOS dan storage browser di web.
- **Supabase Auth:** coba daftar email baru, login dengan password benar, password salah, dan logout. Loading dan error ditangani pada layar login/register.
- **AuthContext:** `AuthProvider` melakukan `getSession()` saat startup dan berlangganan `supabase.auth.onAuthStateChange()`.
- **Route guard:** tanpa login, akses grup pasien/petugas/admin diarahkan ke login. User login diarahkan sesuai role; halaman login/register dilewati jika sesi sudah ada.
- **Database/Realtime:** pasien melakukan pendaftaran; petugas memverifikasi dan memberi antrean; perubahan status tampil di layar pasien dan display.
- **RLS multi-akun:** buat dua akun pasien. Pasien A tidak boleh membaca profil, pendaftaran, atau antrean pribadi pasien B. Ringkasan `queue_public` hanya menampilkan nomor dan status, tidak menampilkan identitas pasien.

## Catatan migrasi

Kode aplikasi menggunakan Supabase saja dan tidak lagi memanggil Firebase/Firestore. SQL ini menyiapkan skema Supabase baru; data yang sebelumnya tersimpan di Firebase tidak ikut berpindah otomatis. Jika ada data lama yang perlu dipertahankan, ekspor dari Firebase dan impor secara terpisah ke tabel yang sesuai sebelum Firebase dinonaktifkan.

## Modul 5: lokasi check-in + surat rujukan

Untuk project yang tabelnya sudah dibuat, jalankan `supabase/modul5-device-access.sql` di **SQL Editor** (aman diulang). File ini:

1. menambah kolom `checkin*` dan `referral*` pada `registrations`;
2. membuat bucket privat `referrals` (maks 5 MB; PDF/JPEG/PNG/WebP);
3. memasang policy storage: pasien hanya menulis/menghapus di folder `<uid>/`, petugas dan admin dapat membaca semua.

Cek: **Storage** menampilkan bucket `referrals` (Private), dan kolom baru muncul di Table Editor.
