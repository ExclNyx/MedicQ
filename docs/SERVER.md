# Server MedicQ (Cloud Functions)

Server kecil di folder `functions/`. Tugasnya memindahkan hal sensitif dari HP ke server.

| Function | Tugas | Kenapa di server |
|---|---|---|
| `mirrorPublicQueue` | Salin `queues` ke `public_queues` tanpa nama dan ID pasien | Pasien bisa lihat posisi antrean tanpa bisa baca data pasien lain |
| `notifyQueueCalled` | Kirim push "Giliran Anda" saat nomor dipanggil | Tetap jalan walau app petugas tertutup. Petugas tidak bisa kirim pesan bebas |
| `scanKtp` | OCR foto KTP | API key OCR hanya ada di server. Wajib login, maksimal 20 scan per akun per hari |

## Syarat

1. Project Firebase harus paket **Blaze** (bayar sesuai pakai). Cloud Functions tidak jalan di paket gratis Spark. Pemakaian kecil biasanya tetap hampir Rp0, tapi kartu wajib terpasang. Pasang batas anggaran di Google Cloud Console → Billing → Budgets & alerts.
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

# 5. deploy server + rules baru
firebase deploy --only functions,firestore:rules,firestore:indexes
```

Urutan penting: deploy **functions dulu atau bersamaan** dengan rules. Rules baru menutup `queues` untuk pasien, jadi aplikasi pasien harus sudah memakai `public_queues`.

## Isi ulang antrean lama (sekali)

Antrean yang dibuat sebelum server aktif belum punya salinan publik.

```bash
cd functions
gcloud auth application-default login      # atau set GOOGLE_APPLICATION_CREDENTIALS
node backfill-public-queues.js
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
