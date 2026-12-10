-- MedicQ: skema Supabase PostgreSQL + RLS + Realtime
-- Jalankan seluruh file ini sekali melalui Supabase Dashboard > SQL Editor > New query.

create extension if not exists pgcrypto;

-- Profil aplikasi terhubung ke Supabase Auth. Password tidak pernah disimpan di tabel ini.
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  role text not null default 'patient' check (role in ('patient', 'staff', 'admin')),
  "displayName" text not null default '',
  "createdAt" timestamptz not null default now()
);

create table if not exists public.patients (
  id text primary key,
  nik text not null unique,
  "fullName" text not null,
  "dateOfBirth" date not null,
  gender text not null check (gender in ('male', 'female')),
  address text not null default '',
  "phoneNumber" text not null default '',
  "isVerified" boolean not null default false,
  "medicalRecordNumber" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create table if not exists public.services (
  id text primary key,
  name text not null,
  code text not null,
  "isActive" boolean not null default true,
  "currentServing" text,
  "currentServingQueueId" uuid
);

create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  "patientId" text not null,
  "patientName" text not null,
  "visitDate" date not null default current_date,
  status text not null check (status in ('REGISTRATION_PENDING', 'VERIFIED', 'QUEUED', 'COMPLETED', 'CANCELLED')),
  complaints text[] not null default '{}',
  "complaintNote" text not null default '',
  "serviceId" text references public.services(id) on update cascade,
  "serviceName" text,
  "queueId" uuid,
  "staffId" uuid references public.users(id) on delete set null,
  "isManual" boolean not null default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create table if not exists public.queues (
  id uuid primary key default gen_random_uuid(),
  "queueNumber" text not null,
  "patientId" text not null,
  "patientName" text not null,
  "serviceId" text not null references public.services(id) on update cascade,
  "serviceName" text not null,
  "registrationId" uuid not null references public.registrations(id) on delete cascade,
  "visitDate" date not null default current_date,
  status text not null check (status in ('WAITING', 'CALLED', 'SERVING', 'COMPLETED', 'SKIPPED')),
  "sequenceNumber" integer not null,
  "queueOrder" integer not null,
  "skipCount" integer not null default 0,
  "callCount" integer not null default 0,
  "createdAt" timestamptz not null default now(),
  "calledAt" timestamptz,
  "servedAt" timestamptz,
  "completedAt" timestamptz,
  "lastSkippedAt" timestamptz,
  unique ("serviceId", "visitDate", "sequenceNumber")
);

create table if not exists public.queue_counters (
  "serviceId" text not null references public.services(id) on update cascade,
  "visitDate" date not null,
  "lastNumber" integer not null default 0,
  primary key ("serviceId", "visitDate")
);

-- Ringkasan antrean yang aman untuk pasien. Tidak menyimpan nama, patientId,
-- registrationId, NIK, atau informasi pribadi lainnya.
create table if not exists public.queue_public (
  id uuid primary key,
  "queueNumber" text not null,
  "serviceId" text not null,
  "serviceName" text not null,
  "visitDate" date not null,
  status text not null,
  "sequenceNumber" integer not null,
  "queueOrder" integer not null,
  "skipCount" integer not null default 0,
  "callCount" integer not null default 0,
  "createdAt" timestamptz not null,
  "calledAt" timestamptz,
  "servedAt" timestamptz,
  "completedAt" timestamptz,
  "lastSkippedAt" timestamptz
);

create index if not exists registrations_patient_date_idx on public.registrations ("patientId", "visitDate", "createdAt" desc);
create index if not exists registrations_date_status_idx on public.registrations ("visitDate", status);
create index if not exists queues_service_date_status_idx on public.queues ("serviceId", "visitDate", status);
create index if not exists queues_patient_idx on public.queues ("patientId", "visitDate");
create index if not exists patients_name_idx on public.patients ("fullName");

-- Ambil role pengguna aktif tanpa terkena policy SELECT users milik pengguna itu sendiri.
create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;

-- Buat profil aplikasi otomatis ketika akun baru dibuat melalui Supabase Auth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, role, "displayName")
  values (
    new.id,
    coalesce(new.email, ''),
    'patient',
    coalesce(new.raw_user_meta_data ->> 'displayName', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do update set
    email = excluded.email,
    "displayName" = case when public.users."displayName" = '' then excluded."displayName" else public.users."displayName" end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_medicq on auth.users;
create trigger on_auth_user_created_medicq
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Jangan izinkan pasien mengubah role sendiri atau menandai dirinya sudah diverifikasi.
create or replace function public.protect_user_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and coalesce(public.current_app_role(), '') <> 'admin' then
    raise exception 'Only admin can change account roles';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_user_role_trigger on public.users;
create trigger protect_user_role_trigger before update on public.users
for each row execute procedure public.protect_user_role();

create or replace function public.protect_patient_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new."isVerified" is distinct from old."isVerified"
    and auth.uid() is not null and coalesce(public.current_app_role(), '') not in ('staff', 'admin') then
    raise exception 'Only staff or admin can verify a patient';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_patient_verification_trigger on public.patients;
create trigger protect_patient_verification_trigger before update on public.patients
for each row execute procedure public.protect_patient_verification();

-- Alokasi nomor antrean atomik agar dua pendaftaran bersamaan tidak mendapat nomor sama.
create or replace function public.get_next_queue_number(p_service_id text, p_date date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare next_number integer;
begin
  if auth.uid() is null or coalesce(public.current_app_role(), '') not in ('staff', 'admin') then
    raise exception 'Only authenticated staff or admin can allocate queue numbers';
  end if;
  insert into public.queue_counters ("serviceId", "visitDate", "lastNumber")
  values (p_service_id, p_date, 1)
  on conflict ("serviceId", "visitDate")
  do update set "lastNumber" = public.queue_counters."lastNumber" + 1
  returning "lastNumber" into next_number;
  return next_number;
end;
$$;
revoke all on function public.get_next_queue_number(text, date) from public;
grant execute on function public.get_next_queue_number(text, date) to authenticated;

-- Sinkronkan ringkasan antrean tanpa membocorkan identitas pasien.
create or replace function public.sync_queue_public()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.queue_public where id = old.id;
    return old;
  end if;

  if new.status in ('WAITING', 'CALLED', 'SERVING') then
    insert into public.queue_public (
      id, "queueNumber", "serviceId", "serviceName", "visitDate", status,
      "sequenceNumber", "queueOrder", "skipCount", "callCount", "createdAt",
      "calledAt", "servedAt", "completedAt", "lastSkippedAt"
    ) values (
      new.id, new."queueNumber", new."serviceId", new."serviceName", new."visitDate", new.status,
      new."sequenceNumber", new."queueOrder", new."skipCount", new."callCount", new."createdAt",
      new."calledAt", new."servedAt", new."completedAt", new."lastSkippedAt"
    )
    on conflict (id) do update set
      "queueNumber" = excluded."queueNumber", "serviceId" = excluded."serviceId",
      "serviceName" = excluded."serviceName", "visitDate" = excluded."visitDate",
      status = excluded.status, "sequenceNumber" = excluded."sequenceNumber",
      "queueOrder" = excluded."queueOrder", "skipCount" = excluded."skipCount",
      "callCount" = excluded."callCount", "createdAt" = excluded."createdAt",
      "calledAt" = excluded."calledAt", "servedAt" = excluded."servedAt",
      "completedAt" = excluded."completedAt", "lastSkippedAt" = excluded."lastSkippedAt";
  else
    delete from public.queue_public where id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists sync_queue_public_trigger on public.queues;
create trigger sync_queue_public_trigger
after insert or update or delete on public.queues
for each row execute procedure public.sync_queue_public();

-- Backfill untuk antrean aktif yang mungkin sudah ada sebelum trigger dibuat.
insert into public.queue_public (
  id, "queueNumber", "serviceId", "serviceName", "visitDate", status,
  "sequenceNumber", "queueOrder", "skipCount", "callCount", "createdAt",
  "calledAt", "servedAt", "completedAt", "lastSkippedAt"
)
select
  id, "queueNumber", "serviceId", "serviceName", "visitDate", status,
  "sequenceNumber", "queueOrder", "skipCount", "callCount", "createdAt",
  "calledAt", "servedAt", "completedAt", "lastSkippedAt"
from public.queues
where status in ('WAITING', 'CALLED', 'SERVING')
on conflict (id) do update set
  "queueNumber" = excluded."queueNumber", "serviceId" = excluded."serviceId",
  "serviceName" = excluded."serviceName", "visitDate" = excluded."visitDate",
  status = excluded.status, "sequenceNumber" = excluded."sequenceNumber",
  "queueOrder" = excluded."queueOrder", "skipCount" = excluded."skipCount",
  "callCount" = excluded."callCount", "createdAt" = excluded."createdAt",
  "calledAt" = excluded."calledAt", "servedAt" = excluded."servedAt",
  "completedAt" = excluded."completedAt", "lastSkippedAt" = excluded."lastSkippedAt";

-- RLS: role petugas/admin dapat melihat dan mengelola operasional; pasien hanya baris miliknya.
alter table public.users enable row level security;
alter table public.patients enable row level security;
alter table public.services enable row level security;
alter table public.registrations enable row level security;
alter table public.queues enable row level security;
alter table public.queue_counters enable row level security;
alter table public.queue_public enable row level security;

drop policy if exists users_select_self_or_staff on public.users;
create policy users_select_self_or_staff on public.users for select to authenticated
using (id = auth.uid() or coalesce(public.current_app_role(), '') in ('staff', 'admin'));
drop policy if exists users_insert_self on public.users;
create policy users_insert_self on public.users for insert to authenticated
with check (id = auth.uid() and role = 'patient');
drop policy if exists users_update_self_or_admin on public.users;
create policy users_update_self_or_admin on public.users for update to authenticated
using (id = auth.uid() or coalesce(public.current_app_role(), '') = 'admin')
with check (id = auth.uid() or coalesce(public.current_app_role(), '') = 'admin');

drop policy if exists patients_select_self_or_staff on public.patients;
create policy patients_select_self_or_staff on public.patients for select to authenticated
using (id = auth.uid()::text or coalesce(public.current_app_role(), '') in ('staff', 'admin'));
drop policy if exists patients_insert_self_or_staff on public.patients;
create policy patients_insert_self_or_staff on public.patients for insert to authenticated
with check (id = auth.uid()::text or coalesce(public.current_app_role(), '') in ('staff', 'admin'));
drop policy if exists patients_update_self_or_staff on public.patients;
create policy patients_update_self_or_staff on public.patients for update to authenticated
using (id = auth.uid()::text or coalesce(public.current_app_role(), '') in ('staff', 'admin'))
with check (id = auth.uid()::text or coalesce(public.current_app_role(), '') in ('staff', 'admin'));
drop policy if exists patients_delete_staff on public.patients;
create policy patients_delete_staff on public.patients for delete to authenticated
using (coalesce(public.current_app_role(), '') in ('staff', 'admin'));

drop policy if exists services_select_authenticated on public.services;
drop policy if exists services_select_public on public.services;
create policy services_select_public on public.services for select to anon, authenticated using (true);
drop policy if exists services_manage_staff on public.services;
create policy services_manage_staff on public.services for all to authenticated
using (coalesce(public.current_app_role(), '') in ('staff', 'admin'))
with check (coalesce(public.current_app_role(), '') in ('staff', 'admin'));

drop policy if exists registrations_select_owner_or_staff on public.registrations;
create policy registrations_select_owner_or_staff on public.registrations for select to authenticated
using ("patientId" = auth.uid()::text or coalesce(public.current_app_role(), '') in ('staff', 'admin'));
drop policy if exists registrations_insert_owner_or_staff on public.registrations;
create policy registrations_insert_owner_or_staff on public.registrations for insert to authenticated
with check ("patientId" = auth.uid()::text or coalesce(public.current_app_role(), '') in ('staff', 'admin'));
drop policy if exists registrations_update_staff on public.registrations;
create policy registrations_update_staff on public.registrations for update to authenticated
using (coalesce(public.current_app_role(), '') in ('staff', 'admin'))
with check (coalesce(public.current_app_role(), '') in ('staff', 'admin'));

drop policy if exists queues_select_owner_or_staff on public.queues;
create policy queues_select_owner_or_staff on public.queues for select to authenticated
using ("patientId" = auth.uid()::text or coalesce(public.current_app_role(), '') in ('staff', 'admin'));
drop policy if exists queues_insert_staff on public.queues;
create policy queues_insert_staff on public.queues for insert to authenticated
with check (coalesce(public.current_app_role(), '') in ('staff', 'admin'));
drop policy if exists queues_update_staff on public.queues;
create policy queues_update_staff on public.queues for update to authenticated
using (coalesce(public.current_app_role(), '') in ('staff', 'admin'))
with check (coalesce(public.current_app_role(), '') in ('staff', 'admin'));
drop policy if exists queues_delete_admin on public.queues;
create policy queues_delete_admin on public.queues for delete to authenticated
using (coalesce(public.current_app_role(), '') = 'admin');

drop policy if exists queue_public_select_authenticated on public.queue_public;
drop policy if exists queue_public_select_public on public.queue_public;
create policy queue_public_select_public on public.queue_public for select to anon, authenticated using (true);
-- queue_counters diakses hanya oleh fungsi SECURITY DEFINER.

-- Data awal poli sesuai pilihan yang sudah ada di aplikasi MedicQ.
insert into public.services (id, name, code, "isActive") values
  ('poli_umum', 'Poli Umum', 'A', true),
  ('poli_gigi', 'Poli Gigi', 'B', true),
  ('kia', 'KIA', 'C', true),
  ('lansia', 'Poli Lansia', 'D', true),
  ('poli_lainnya', 'Poli Lainnya', 'E', true)
on conflict (id) do nothing;

-- Hak SQL dasar; RLS di atas tetap menentukan baris mana yang boleh diakses.
grant usage on schema public to anon, authenticated;
grant select on public.services to anon, authenticated;
grant select, insert, update on public.users to authenticated;
grant select, insert, update, delete on public.patients to authenticated;
grant select, insert, update, delete on public.registrations to authenticated;
grant select, insert, update, delete on public.queues to authenticated;
grant select on public.queue_public to anon, authenticated;

-- Aktifkan Realtime untuk tabel yang didengarkan aplikasi.
do $$
declare table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['users', 'registrations', 'queues', 'queue_public', 'services'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end $$;

-- ===== Modul 5: Device Access (lokasi check-in + surat rujukan) =====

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
