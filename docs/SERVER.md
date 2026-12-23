# Firebase MedicQ

## Antrean dengan paket Spark

Jalankan perintah berikut dari folder utama setelah memeriksa proyek tujuan. Uji emulator memakai data fiktif.

```sh
npm run test:rules
firebase deploy --project medicq --only firestore:rules,firestore:indexes
```

Gunakan aplikasi terbaru di seluruh loket. Versi lama yang hanya menulis `queues` dapat ditolak. Saat menerbitkan atau mengubah nomor, aplikasi petugas menulis `queues` dan `public_queues` dalam satu transaksi. Aturan Firestore memeriksa kecocokan kedua dokumen. Pasien hanya bisa membuka detail nomornya sendiri. Akun yang sudah masuk dapat membaca nomor, poli, tanggal, status, urutan dan jumlah panggilan di papan.

Untuk menguji, daftarkan kunjungan fiktif lalu panggil, lewati dan selesaikan nomornya. Periksa tampilan pasien dan TV. Nomor lama yang belum memiliki salinan muncul setelah statusnya diperbarui melalui aplikasi baru.

Untuk migrasi opsional, tinjau dahulu data lama dan akses akun admin. Dari folder `functions`, pasang dependensi dan autentikasi dengan Application Default Credentials. Tetapkan `GCLOUD_PROJECT` secara eksplisit lalu jalankan `node backfill-public-queues.js YYYY-MM-DD` untuk satu tanggal kunjungan. Skrip hanya menambahkan salinan yang belum ada.

## Cloud Functions opsional

Untuk push otomatis dan OCR, samakan `EXPO_PUBLIC_FUNCTIONS_REGION` dengan region di `functions/config.js`.

| Function | Tugas | Kenapa di server |
|---|---|---|
| `notifyQueueCalled` | Kirim push "Giliran Anda" saat nomor dipanggil | Tetap jalan walau app petugas tertutup. Petugas tidak bisa kirim pesan bebas |
| `scanKtp` | OCR foto KTP | API key OCR hanya ada di server. Wajib login, maksimal 20 scan per akun per hari |

## Syarat

1. Cloud Functions memerlukan **Blaze** dengan penagihan berdasarkan pemakaian. Tinjau biaya dan atur pemberitahuan anggaran sebelum mengaktifkan layanan.
2. Node.js 22 dan Firebase CLI: `npm install -g firebase-tools`.

## Langkah pasang (sekali)

```bash
# 1. login
firebase login

# 2. cek region database: Firebase Console -> Firestore Database -> tab Data -> "Location"
#    Jakarta = asia-southeast2. Kalau beda, ubah REGION di functions/config.js
#    DAN EXPO_PUBLIC_FUNCTIONS_REGION di .env

# 3. pasang dependensi server dan tes logikanya
cd functions
npm install
npm test
cd ..

# 4. simpan API key OCR sebagai secret (akan diminta mengetik nilainya)
firebase functions:secrets:set OCR_SPACE_API_KEY

# 5. deploy kedua fungsi opsional dari folder utama
cd ..
firebase deploy --project medicq --only functions:notifyQueueCalled,functions:scanKtp
```

## Cek berhasil

1. Panggil nomor dari akun petugas. Dalam beberapa detik, dokumen `public_queues/{id}` muncul di Firestore, tanpa `patientName`.
2. HP pasien (development build, perangkat asli, sudah menekan Aktifkan notifikasi) menerima push.
3. Scan KTP berhasil. Dokumen `rate_limits/ocr_...` bertambah.
4. Lihat log: `firebase functions:log`.

## Notifikasi Android butuh FCM

Push ke Android memakai FCM. Di `npx eas-cli@latest credentials` pilih Android lalu upload **FCM V1 service account key** dari Firebase Console (Project settings → Service accounts). Tanpa itu, token push tidak bisa dibuat.

## Opsional: Enhanced Push Security

Di expo.dev (Project → Credentials) nyalakan Enhanced Push Security, buat access token, lalu isi `functions/.env`:

```
EXPO_ACCESS_TOKEN=...
```

Deploy ulang. Setelah itu push hanya bisa dikirim oleh server kamu.

## Yang BELUM aman

- **Geofence tetap cek di HP.** Orang bisa pakai fake GPS atau menulis ke Firestore langsung. Anggap ini kemudahan, bukan pengaman. Untuk benar-benar aman, buat function `registerVisit` yang cek lokasi dan menjadi satu-satunya jalan membuat pendaftaran.
- **Data pasien nyata** butuh izin hukum, catatan akses (audit log), dan enkripsi tambahan.
- Tidak ada **App Check**. Menambahkannya mempersulit pemakaian server dari luar aplikasi resmi.

## Tinjauan aturan akses lokal

Hasil berikut berlaku untuk `firestore.rules` lokal. Uji emulator memakai data fiktif. Aturan harus ditinjau terhadap format dokumen lama sebelum diterapkan ke server.

```json
{
  "score": 3,
  "summary": "Akses pasien dibatasi berdasarkan UID dan status. Cakupan akses staf dan validasi kunjungan masih perlu ditinjau sebelum penggunaan dengan pasien nyata.",
  "findings": [
    {
      "check": "Akses staf",
      "severity": "moderate",
      "issue": "Petugas dapat membaca seluruh profil pasien dan dokumen pengguna, termasuk token push yang disimpan di sana.",
      "recommendation": "Pisahkan token perangkat dari profil umum dan batasi data sesuai unit pelayanan."
    },
    {
      "check": "Validasi kunjungan",
      "severity": "moderate",
      "issue": "Radius, tanggal kunjungan yang benar dan batas satu pendaftaran per hari belum dipastikan oleh server.",
      "recommendation": "Validasi kunjungan dan keunikannya dalam transaksi server sebelum membuka layanan untuk data nyata."
    }
  ]
}
```
