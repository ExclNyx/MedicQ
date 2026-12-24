# Demo Modul 6 MedicQ

Masuk sebagai pasien, lalu buka **Notifikasi dan pengingat** dari Akses Pasien atau beranda antrean. Gunakan akun uji dengan nomor antrean hari ini untuk menguji halaman status. Tanpa nomor aktif, pemeriksaan akses tetap mengarahkan pasien ke pendaftaran.

## Persiapan Android

1. Untuk pengingat lokal, jalankan `npx expo start --go`. Untuk remote push Android, gunakan APK MedicQ pada ponsel fisik. Expo Go Android tidak menerima remote push pada SDK 58.
2. Proyek [EAS MedicQ](https://expo.dev/accounts/excl01s-team/projects/medicq) sudah ditautkan. Di environment **preview**, pastikan `EXPO_PUBLIC_SUPABASE_URL` dan `EXPO_PUBLIC_SUPABASE_ANON_KEY` cocok dengan .env lokal. File .env dikecualikan dari Git. Periksa juga konfigurasi OCR sesuai kebutuhan demo. Jangan taruh service role atau kunci privat di EXPO_PUBLIC.
3. Aplikasi Android memakai paket `com.medicq.app` dan google-services.json dari proyek Firebase `medicq`. Pastikan kredensial FCM V1 untuk proyek yang sama tersedia di EAS lewat `npx eas-cli@latest credentials -p android`. Ikuti [panduan FCM resmi](https://docs.expo.dev/push-notifications/fcm-credentials/). Simpan kunci privat di luar repo. Firebase dipakai sebagai transport push Android. Auth, data dan Realtime tetap di Supabase.
4. Jalankan `npx eas-cli@latest build --platform android --profile preview` dan pasang APK. Untuk iOS gunakan build bertanda tangan dengan kredensial APNs.
5. Migrasi [modul6-notifications.sql](../supabase/modul6-notifications.sql) sudah aktif di Supabase MedicQ. Untuk database baru, terapkan setelah schema.sql. Registrasi token mengikuti sesi login. Setelah keluar dan masuk lagi, daftarkan perangkat kembali.

## Urutan demonstrasi

| Kriteria | Langkah dan hasil yang harus diperiksa |
| --- | --- |
| Lokal dan terjadwal (5%) | Izinkan notifikasi, uji kirim sekarang, lalu coba 5 detik. Periksa panel sistem. Saat izin ditolak, peringatan antrean dalam aplikasi dan getaran tetap tersedia. |
| Codelab 1 | Masukkan waktu lokal dua menit ke depan dan jadwalkan setiap hari. Periksa notifikasi muncul dan jadwal masih tercantum sesudah aplikasi dibuka ulang. |
| Codelab 2 | Buat dua jadwal berbeda. Batalkan satu, buka ulang dan periksa hanya jadwal lain yang tersisa. Tunggu sampai waktu jadwal yang dibatalkan untuk memastikan tidak berbunyi. |
| Token (5%) | Pilih **Daftarkan perangkat**. Pastikan ada token Expo dan pesan tersimpan di Supabase. Jangan tampilkan token di tangkapan layar publik. |
| Push jarak jauh (10%) | Pilih **Kirim push uji ke HP ini**. Tiket berarti Expo menerima permintaan. Periksa penerimaan di HP. Untuk pengujian terpisah, gunakan [Expo Push Tool](https://expo.dev/notifications) dengan token perangkat dan JSON data di bawah. |
| Codelab 3 dan listener (15% untuk listener dan routing) | Ulangi pengiriman saat aplikasi aktif, di latar belakang, dan setelah ditutup dari daftar aplikasi terakhir. Ketuk pemberitahuan setiap kali. Hindari Force Stop di pengaturan Android. Saat aktif, cek waktu penerimaan. |
| Integrasi Supabase | Dengan aplikasi pasien di latar belakang, gunakan akun petugas di perangkat lain untuk memanggil dan memanggil ulang antrean uji. Setiap panggilan harus membuka status antrean saat diketuk. Pastikan pasien lain tidak menerima pesan. |

Ketiga codelab bernilai total 30%. Contoh kolom **Data** di Expo Push Tool

```json
{"screen":"queue-status"}
```

Coba juga `history`, `notifications`, serta objek kosong `{}` untuk beranda. Rute asing kembali ke beranda. Hak akses pasien tetap diperiksa. Keluar dari akun membatalkan pengingat lokal milik akun tersebut.

## Tanya jawab (15%) dan modifikasi langsung (20%)

- Jelaskan perbedaan pemicu TIME_INTERVAL dan DAILY serta alasan pembatalan memakai identifier yang dikembalikan oleh sistem. Latih mengubah 5 detik menjadi 15 detik di [push.ts](../src/services/push.ts).
- Tunjukkan perbedaan listener penerimaan, listener ketukan dan respons terakhir saat cold start di [useNotificationRouting.ts](../src/hooks/useNotificationRouting.ts). Latih mengganti tujuan push uji menjadi history.
- Jelaskan bahwa pg_net mengantrekan pengiriman setelah transaksi panggilan berhasil. Kegagalan pengiriman tidak boleh membatalkan panggilan. Pemicu tidak menyertakan nama, NIK atau keluhan pasien.
- Uji regresi dengan pendaftaran, izin lokasi, pilih dan batalkan dokumen, kamera depan/belakang, serta pemanggilan antrean dengan izin notifikasi ditolak.
