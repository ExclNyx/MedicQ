-- MedicQ Modul 5: lokasi check-in. Aman dijalankan ulang (Supabase > SQL Editor).
alter table public.registrations add column if not exists "checkinLatitude" double precision;
alter table public.registrations add column if not exists "checkinLongitude" double precision;
alter table public.registrations add column if not exists "checkinAccuracy" double precision;
alter table public.registrations add column if not exists "checkinDistance" integer;
