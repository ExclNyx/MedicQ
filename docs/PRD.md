# MedicQ — kebutuhan layanan antrean puskesmas

## Tujuan

Pasien mengetahui kapan harus menuju poli tanpa terus menanyakan posisi ke loket. Petugas dapat memproses kunjungan dari aplikasi dan loket dalam satu urutan. Satu instalasi melayani satu puskesmas dan kunjungan pada hari yang sama.

## Alur dan kriteria penerimaan

| Pengguna | Kebutuhan | Hasil yang diharapkan |
| --- | --- | --- |
| Pasien | Masuk dan melengkapi identitas | NIK, nama, tanggal lahir, jenis kelamin, alamat dan nomor telepon diperiksa. Pemindaian KTP opsional. Isian manual tetap tersedia. |
| Pasien | Mendaftar kunjungan | Jika lokasi diwajibkan, pendaftaran hanya aktif di area layanan. Pendaftaran menunggu verifikasi. Pengiriman ulang dari aplikasi tidak membuat dua kunjungan aktif. |
| Petugas | Mencari dan memverifikasi pasien | Pencarian menerima nama, NIK atau nomor rekam medis. Identitas yang diperiksa harus cocok dengan kunjungan hari ini. |
| Petugas | Menentukan poli | Keluhan dicatat dan petugas mengonfirmasi poli. Pengiriman ulang untuk kunjungan yang sama mempertahankan nomor. |
| Petugas | Melayani pasien tanpa aplikasi | Periksa identitas di loket. Masukkan nama, catatan bila diperlukan, dan poli. Simpan nomor, kunjungan dan penghitung poli dalam satu transaksi. |
| Pasien | Memantau giliran | Setelah nomor terbit, tampilkan nomor sendiri, poli, nomor aktif, jumlah pasien di depan dan pemberitahuan panggilan. Hindari janji waktu tanpa data durasi. |
| Petugas | Mengatur urutan | Satu nomor aktif per poli. Panggil ulang menambah jumlah panggilan. Pasien yang dilewati pindah ke belakang dengan nomor yang sama. Selesai menutup kunjungan terkait. |
| Pasien | Melihat riwayat | Pasien dapat membuka 20 kunjungan terbarunya tanpa mendaftar lagi. |
| Admin dan petugas | Memantau layanan | Ringkasan harian per poli. Layar ruang tunggu hanya menampilkan nomor dan status tanpa identitas pasien. |

## Data dan batasan

- Profil akun ada di `users`, identitas di `patients`, kunjungan di `registrations`, serta nomor antrean di `queues`. Penghitung harian per poli ada di `queue_counters`. Transaksi petugas juga menyimpan data terbatas ke `public_queues`. Firestore menolak transaksi jika isi kedua dokumen tidak cocok.
- Pasien hanya boleh membaca rekam kunjungan dan antrean pribadinya. Papan antrean memakai data terbatas dan memerlukan sesi masuk. Akses petugas dan admin mengikuti aturan Firestore.
- Pendaftaran memakai lokasi perangkat bila diaktifkan. Untuk penggunaan dengan data pasien nyata, validasi lokasi dan batas kunjungan juga perlu ditegakkan di server. Tinjau hak akses tiap petugas dan kebijakan penyimpanan data.
- Pengelolaan akun petugas, perubahan konfigurasi poli, reservasi lintas hari, pembayaran, dan pengingat melalui SMS berada di luar alur aplikasi saat ini.

## Validasi sebelum rilis

Uji dua petugas yang memanggil nomor sama, koneksi terputus, pemulihan setelah aplikasi ditutup, izin perangkat ditolak, dan keterbacaan layar kecil dengan ukuran huruf besar. Pastikan data pribadi tidak muncul di layar ruang tunggu. Lihat [pemeriksaan perangkat](../README.md) dan [konfigurasi server](SERVER.md).
