# MedicQ

Aplikasi antrean puskesmas dengan Expo SDK 58, Expo Router, Firebase Authentication, Firestore dan Zustand. Gunakan data pasien fiktif untuk demo.

## Video demonstrasi

Di folder lokal `media/` tersedia [panduan 52 detik](media/MedicQ.mp4), [intro 5,8 detik](media/MedicQ-Intro.mp4) dan [sampul](media/MedicQ-cover.jpg). Keduanya memakai H.264 dan audio AAC, 1920 × 1080 pada 30 fps. Tampilan berasal dari komponen MedicQ yang dijalankan di web dengan data fiktif. GPS, akun, data jaringan dan notifikasi disimulasikan atau dinonaktifkan. Folder video dikecualikan dari Git agar tidak ikut terkirim bersama kode.

## Menjalankan proyek

Gunakan Node.js 22 atau 24 dan npm. Di Windows, jalankan dari folder MedicQ.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npx expo start -c
```

`npm run web` membuka versi web. Untuk menguji push, kamera dan integrasi peta Android gunakan build di HP. Setelah mengubah konfigurasi native, buat ulang build.

## Firebase dan konfigurasi

1. Aktifkan Email/Password dan Firestore di proyek Firebase yang sesuai. Daftarkan Android dengan paket `com.medicq.app`. Cocokkan `google-services.json` dengan proyek tersebut. Untuk web, isi seluruh `EXPO_PUBLIC_FIREBASE_*` dengan konfigurasi Web App. Nilai kosong memakai konfigurasi Android.
2. Pasien mendaftar melalui aplikasi. Untuk petugas atau admin, buat akun Authentication lalu isi `users/{uid}` dengan `displayName`, `email`, `createdAt` berupa timestamp dan `role` bernilai `staff` atau `admin`. Jika pernah memakai akun contoh dari skrip lama, ganti kata sandinya atau nonaktifkan akun itu.
3. [Panduan server](docs/SERVER.md) memuat langkah konfigurasi Functions, OCR dan FCM. Samakan `EXPO_PUBLIC_FUNCTIONS_REGION` dengan region server. Posisi pasien dan layar TV memakai `public_queues` yang diisi fungsi `mirrorPublicQueue`. Sesudah login, pilih poli di dasbor petugas lalu buka **Antrean → Layar ruang tunggu**.
4. Atur `EXPO_PUBLIC_CLINIC_LAT`, `EXPO_PUBLIC_CLINIC_LNG` dan `EXPO_PUBLIC_CLINIC_RADIUS` dalam meter untuk lokasi sebenarnya. Koordinat bawaan hanya contoh. Aktifkan `EXPO_PUBLIC_GEOFENCE_ENFORCED=true` saat rilis. Tanpa `GOOGLE_MAPS_API_KEY`, build Android tetap menampilkan jarak GPS. Batasi penggunaan kunci Maps sesuai aplikasi dan sertifikatnya.
5. Atur variabel secara terpisah untuk environment EAS development, preview dan production. Cocokkan file konfigurasi Firebase dan kredensial push dengan masing-masing proyek. Simpan kunci OCR di secret Functions. Jangan menaruh secret server di `EXPO_PUBLIC_*` atau mencetaknya di log. `EXPO_PUBLIC_KTP_OCR_MOCK=true` menonaktifkan pemindaian.

## Pemeriksaan lokal

```sh
npm run lint
npm run typecheck
npm test
npm run test:rules
```

`npm test` menjalankan tes logika server, pembacaan hasil OCR, respons REST, pemulihan koneksi, pembatalan dan simulasi antrean. `npm run test:rules` memerlukan Firebase CLI dan Java 25 untuk Firestore Emulator lokal dengan proyek `demo-medicq` di 127.0.0.1 port 18081.

| Hasil uji lokal | Bukti |
| --- | --- |
| Lint dan TypeScript | Lulus tanpa error dan peringatan |
| Logika aplikasi dan server | 19 tes lulus, ditambah simulasi pemrosesan antrean |
| Firestore Emulator | 1 tes integrasi lulus pada data fiktif. Pasien bisa membuat profil dan mendaftar. Perubahan role, verifikasi sendiri, akses profil orang lain dan penulisan antrean ditolak. |
| Pemeriksaan komponen web dengan data uji | Lebar 320, 430 dan 768 piksel. Layar masuk, akses pasien, pendaftaran, status verifikasi, beranda, detail antrean, dasbor petugas, keluhan, riwayat dan laporan admin berhasil dimuat. |
| Pemulihan kesalahan di web | Simulasi profil, pendaftaran, penerbitan nomor dan laporan admin gagal sekali, kemudian berhasil setelah dicoba lagi. Navigasi setelah verifikasi diuji dengan router pengganti. |
| Ekspor Expo sebelum revisi terakhir | Android 6,4 MB, iOS 6 MB, web 36 rute statis. Ukuran tersebut adalah bundle Hermes, bukan ukuran aplikasi terpasang. |

## Minggu 13 — performa dan memori

| Skenario | Sebelum | Sesudah |
| --- | ---: | ---: |
| Dokumen dikonversi dalam 10 snapshot sintetis | 30.000 | 1.000 |
| Nomor hari ini per snapshot, urutan sama | 100 | 100 |
| Render empat kartu statistik untuk 10 perubahan jumlah yang menunggu | 40 | 10 |
| Listener simulasi tersisa setelah 10 kali tutup | 0 | 0 |
| Berkas aset dari ekspor Android | 46 | 28 |

`node scripts/queue-check.cjs` menguji repository dengan 3.000 dokumen per poli, termasuk 100 untuk hari ini. Filter tanggal sekarang dijalankan dalam kueri. Jumlah konversi ini tidak mengukur biaya Firestore atau kecepatan HP. Perbandingan aset berasal dari dua ekspor lokal sebelum dan sesudah mempersempit impor ikon.

Uji render menjalankan komponen dasbor petugas di Chrome dengan data uji. Setelah tampilan awal, jumlah pasien menunggu diubah sepuluh kali. Penghitung dipasang di dalam `StatCard`. Tanpa `memo`, keempat kartu masing-masing dirender sepuluh kali. Dengan `memo`, hanya kartu Menunggu antrean yang dirender ulang. Ini mengurangi jumlah render 75% pada skenario tersebut. Listener laporan admin juga kembali ke nol setelah halaman ditutup dalam simulasi.

**Pengujian yang masih perlu perangkat**

- Bandingkan dua build pada HP, data, jaringan dan skenario yang sama. Setelah pemanasan, jalankan `npm run profile:android` dengan satu perangkat terhubung ke ADB. Gulir dasbor terus selama 15 detik. Ulangi tiga kali dan catat median FPS selama skenario, sampel CPU, PSS awal dan akhir. Waktu diam memengaruhi FPS. Nilai kosong berarti perangkat tidak menyediakan metrik.
- Di React DevTools Profiler, rekam saat satu nomor berubah. Periksa kartu statistik yang nilainya tetap. Buka dan tutup halaman antrean serta lokasi sepuluh kali lalu periksa listener, pemakaian GPS dan tren memori. Simpan bukti per perangkat tanpa identitas pasien.

## Minggu 14 — validasi rilis

Versi awal 1.0.0 dengan Android versionCode 2 dan iOS buildNumber 1. Periksa versi terakhir yang pernah didistribusikan sebelum menaikkan nomor build lokal di `app.json`. Profil `release-apk` memakai environment production untuk pemasangan internal. Profil `production` menghasilkan Android App Bundle untuk distribusi.

```sh
npx eas-cli@latest build --platform android --profile release-apk
npx eas-cli@latest build --platform android --profile production
```

**Belum tervalidasi pada binary rilis**. Catat versi, model HP, OS, hasil, bukti, dan bug untuk setiap skenario berikut.

- [ ] Pasien mendaftar, melengkapi profil, mengambil kunjungan dan mendapat nomor setelah verifikasi petugas.
- [ ] Panggil, panggil ulang, lewatkan, selesaikan, cek riwayat dan periksa layar TV tanpa nama pasien.
- [ ] Coba jaringan lambat atau terputus, ketuk Coba lagi, lalu periksa agar data tidak ganda.
- [ ] Uji izin lokasi, kamera, galeri dan notifikasi saat diterima dan ditolak. Uji ketukan push dari latar belakang.
- [ ] Uji Android dan iOS, ukuran layar kecil dan besar, ukuran font, keyboard dan tema gelap.
- [ ] Pastikan proyek Firebase, rules, indeks, Functions dan kredensial sudah benar. Uji pemasangan dan pembukaan build bertanda tangan.

Dasbor admin menampilkan ringkasan harian, nomor per poli dan akses layar ruang tunggu melalui koleksi public_queues. Manajemen staf dan konfigurasi poli tetap masuk rencana portal web. Pencarian nama parsial membaca pasien per 40 dokumen dan menampilkan hingga 30 hasil. Bila tidak ada kecocokan, seluruh koleksi bisa terbaca. Riwayat memakai indeks patientId dan createdAt dalam firestore.indexes.json. Geofence diperiksa di HP. Sebelum memakai data nyata, tinjau akses staf, audit aktivitas dan validasi kunjungan di server.

[Peta kode](docs/PETA_PROYEK.md) · [Alur pasien](docs/PATIENT_FLOW.md) · [Kebutuhan produk](docs/PRD.md)
