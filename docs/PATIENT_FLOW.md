# Alur Pasien MedicQ

1. Pasien membuat akun melalui Supabase Auth.
2. Trigger database membuat profil akun pada `public.users`.
3. Pasien melengkapi data diri pada `public.patients`.
4. Pasien membuat pendaftaran kunjungan pada `public.registrations`.
5. Petugas memverifikasi data dan keluhan, lalu menentukan poli.
6. Petugas menerbitkan nomor melalui fungsi database atomik `get_next_queue_number` dan menyimpan antrean pada `public.queues`.
7. Trigger antrean memperbarui `public.queue_public`, yang hanya berisi nomor, poli, status, dan urutan antrean tanpa data identitas.
8. Pasien mendengarkan perubahan pendaftaran, antrean miliknya, dan ringkasan antrean poli melalui Supabase Realtime.

Akses data dilindungi oleh RLS. Pasien hanya dapat membaca data pribadi miliknya; akun petugas/admin memperoleh akses operasional berdasarkan role.
