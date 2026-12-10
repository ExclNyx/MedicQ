-- MedicQ Modul 5 (Device Access): lokasi check-in + surat rujukan.
-- Aman dijalankan ulang. Jalankan di Supabase Dashboard > SQL Editor > New query.

-- 1) Kolom baru pada pendaftaran kunjungan.
alter table public.registrations add column if not exists "checkinLatitude" double precision;
alter table public.registrations add column if not exists "checkinLongitude" double precision;
alter table public.registrations add column if not exists "checkinAccuracy" double precision;
alter table public.registrations add column if not exists "checkinDistance" integer;
alter table public.registrations add column if not exists "referralPath" text;
alter table public.registrations add column if not exists "referralName" text;
alter table public.registrations add column if not exists "referralMime" text;
alter table public.registrations add column if not exists "referralSize" integer;

-- 2) Bucket privat untuk surat rujukan (maks 5 MB; PDF/JPEG/PNG/WebP).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('referrals', 'referrals', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 3) RLS storage: pasien hanya menulis/menghapus di folder miliknya (<uid>/...); petugas & admin dapat membaca semua.
drop policy if exists referrals_insert_own on storage.objects;
create policy referrals_insert_own on storage.objects for insert to authenticated
with check (bucket_id = 'referrals' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists referrals_select_owner_or_staff on storage.objects;
create policy referrals_select_owner_or_staff on storage.objects for select to authenticated
using (
  bucket_id = 'referrals'
  and ((storage.foldername(name))[1] = auth.uid()::text or coalesce(public.current_app_role(), '') in ('staff', 'admin'))
);

drop policy if exists referrals_delete_own on storage.objects;
create policy referrals_delete_own on storage.objects for delete to authenticated
using (bucket_id = 'referrals' and (storage.foldername(name))[1] = auth.uid()::text);
