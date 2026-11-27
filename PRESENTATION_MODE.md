# MedicQ — mode presentasi Expo Go

## Yang dinonaktifkan sementara
- Notifikasi sistem / push notification
- Haptic / getaran saat antrean berubah

## Yang tetap berjalan
- Supabase Authentication
- Pembacaan dan pemantauan pendaftaran melalui Supabase Realtime subscription
- Pembaruan status dan posisi antrean di UI selama listener/query diizinkan Rules dan koneksi tersedia
- Alur halaman pasien, petugas, dan admin yang sudah ada di project

Notifikasi sengaja dijadikan no-op agar aplikasi tidak mengimpor `expo-notifications` saat runtime Expo Go. Untuk mengaktifkan notifikasi lagi nanti, gunakan Development Build dan integrasikan service notifikasi setelah alur antrean utama stabil.

## Menjalankan project
```bash
npm install
npx expo start -c
```

Query penting dalam mode presentasi memakai filter satu-field dan penyortiran di aplikasi untuk mengurangi kebutuhan database index. Supabase Row Level Security (RLS) tetap harus mengizinkan operasi tersebut. Untuk data produksi, pindahkan filter/sort ke query terindeks dan deploy index yang sesuai.


## Stabilitas presentasi
- Login pasien masuk ke Akses Pasien terlebih dahulu, bukan langsung ke Home yang mensyaratkan nomor antrean.
- Role yang tidak valid tidak akan dipetakan otomatis sebagai pasien/petugas; login akan menampilkan pesan untuk memperbaiki users/{UID}.
- React Compiler eksperimental dinonaktifkan pada konfigurasi presentasi untuk mengurangi variabel saat debugging.
- Query Supabase demo menggunakan filter lokal pada dataset kecil untuk menghindari kebutuhan database index di jalur utama; ini bukan pola yang disarankan untuk dataset produksi besar.
