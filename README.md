# MedicQ

MedicQ membantu pasien mendaftar kunjungan, melihat posisi antrean, dan menerima panggilan poli. Petugas memverifikasi identitas, mencatat keluhan, menerbitkan nomor, dan mengelola antrean. Admin dapat memantau layanan harian.

## Alur layanan

- **Pasien** melengkapi profil, mendaftar untuk hari ini, lalu menunjukkan identitas di loket. Setelah petugas menentukan poli, nomor muncul otomatis. Riwayat kunjungan dapat dibuka meskipun belum ada antrean hari ini.
- **Petugas** membuka **Pendaftaran dan verifikasi** untuk melayani pendaftar dari aplikasi. Untuk pasien tanpa aplikasi, gunakan **Daftar di loket**. Kedua jalur menggunakan urutan nomor yang sama per poli dan tanggal.
- **Kontrol antrean** ada di dasbor. Memanggil nomor berikutnya menyelesaikan layanan sebelumnya. Panggil ulang mempertahankan nomor. Memindahkan pasien ke akhir antrean mempertahankan nomor dan mengubah urutan.
- **Layar ruang tunggu** menampilkan nomor dari koleksi publik tanpa nama pasien. **Admin** dapat melihat ringkasan dan rincian per poli.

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
3. Terapkan [aturan dan indeks Firestore](docs/SERVER.md). Pada paket Spark, aplikasi petugas langsung menyimpan nomor tanpa identitas ke `public_queues` dalam transaksi antrean. Pakai versi terbaru di semua perangkat petugas. Sesudah login, pilih poli di dasbor petugas lalu buka **Antrean → Layar ruang tunggu**. Push dari server dan pemindaian KTP memerlukan konfigurasi Functions terpisah.
4. Atur `EXPO_PUBLIC_CLINIC_LAT`, `EXPO_PUBLIC_CLINIC_LNG` dan `EXPO_PUBLIC_CLINIC_RADIUS` dalam meter untuk lokasi sebenarnya. Koordinat bawaan hanya contoh. Aktifkan `EXPO_PUBLIC_GEOFENCE_ENFORCED=true` saat rilis. Tanpa `GOOGLE_MAPS_API_KEY`, build Android tetap menampilkan jarak GPS. Batasi penggunaan kunci Maps sesuai aplikasi dan sertifikatnya.
5. Atur variabel secara terpisah untuk environment EAS development, preview dan production. Cocokkan file konfigurasi Firebase dan kredensial push dengan masing-masing proyek. Simpan kunci OCR di secret Functions. Jangan menaruh secret server di `EXPO_PUBLIC_*` atau mencetaknya di log. `EXPO_PUBLIC_KTP_OCR_MOCK=true` menonaktifkan pemindaian.

## Pemeriksaan lokal

```sh
npm run lint
npm run typecheck
npm test
npm run test:rules
```

`npm test` memeriksa transaksi antrean, verifikasi, data publik, notifikasi, pembacaan KTP, pencarian dan pemrosesan daftar antrean. `npm run test:rules` memakai Firebase CLI dan Java 25 untuk menjalankan Firestore Emulator dengan proyek lokal `demo-medicq` di 127.0.0.1 port 18081. Gunakan data fiktif selama pengujian.

## Minggu 13 — performa dan memori

`node scripts/queue-check.cjs` menguji kueri pada 3.000 dokumen per poli. Pada 10 kali pembacaan, hanya 100 nomor hari ini yang dikonversi per pembacaan dan tidak ada listener tersisa setelah ditutup. Ini mengukur jumlah dokumen yang diproses secara lokal. Kecepatan perangkat dan biaya Firestore perlu diukur terpisah.

Dasbor memantau pendaftaran masuk, kunjungan terverifikasi, dan antrean poli terpilih. Halaman petugas lain hanya membuka listener yang diperlukan selama layar aktif. Layar pencarian tidak membuka listener antrean.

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

[Kebutuhan produk](docs/PRD.md) · [Konfigurasi server](docs/SERVER.md)
