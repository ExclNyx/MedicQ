-- MedicQ: upload surat rujukan. Aman dijalankan ulang (Supabase > SQL Editor).

-- 1) Kolom metadata berkas di registrations
alter table public.registrations add column if not exists "referralPath" text;
alter table public.registrations add column if not exists "referralName" text;
alter table public.registrations add column if not exists "referralMime" text;
alter table public.registrations add column if not exists "referralSize" integer;

-- 2) Bucket privat, maks 5 MB, hanya PDF/JPG/PNG/WebP
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('referrals', 'referrals', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

-- 3) Policy: folder pertama path = uid pemilik
drop policy if exists referrals_insert_own on storage.objects;
create policy referrals_insert_own on storage.objects for insert to authenticated
with check (bucket_id = 'referrals' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists referrals_select_own_or_staff on storage.objects;
create policy referrals_select_own_or_staff on storage.objects for select to authenticated
using (
  bucket_id = 'referrals'
  and ((storage.foldername(name))[1] = auth.uid()::text
       or coalesce(public.current_app_role(), '') in ('staff', 'admin'))
);

drop policy if exists referrals_delete_own on storage.objects;
create policy referrals_delete_own on storage.objects for delete to authenticated
using (bucket_id = 'referrals' and (storage.foldername(name))[1] = auth.uid()::text);
