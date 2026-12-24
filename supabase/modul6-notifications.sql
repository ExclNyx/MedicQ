-- Modul 6. Jalankan sesudah schema.sql. Token tidak diekspos ke Data API.
create extension if not exists pg_net;
create schema if not exists medicq_private;
revoke all on schema medicq_private from public, anon, authenticated;

create table if not exists medicq_private.push_devices (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,200}\]$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid unique not null references auth.sessions(id) on delete cascade
);
alter table medicq_private.push_devices enable row level security;
create index if not exists push_devices_user_idx on medicq_private.push_devices(user_id);

-- Satu token per sesi. Identitas pasien selalu berasal dari sesi Supabase.
create or replace function public.medicq_register_push(device_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := (auth.jwt()->>'session_id')::uuid;
begin
  if not exists (select 1 from auth.sessions s join public.users u on u.id=s.user_id
    where s.id=sid and s.user_id=auth.uid() and u.role='patient') then
    raise exception 'Sesi pasien tidak aktif';
  end if;
  delete from medicq_private.push_devices where session_id=sid;
  if device_token is not null then
    insert into medicq_private.push_devices(token,user_id,session_id)
    values(device_token,auth.uid(),sid)
    on conflict(token) do update set user_id=excluded.user_id, session_id=excluded.session_id;
  end if;
end $$;
revoke all on function public.medicq_register_push(text) from public, anon;
grant execute on function public.medicq_register_push(text) to authenticated;

-- pg_net mengirim setelah commit. Jangan kirim nama, keluhan atau identitas pasien.
create or replace function medicq_private.notify_queue_call()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  recipient text;
begin
  for recipient in select d.token from medicq_private.push_devices d
    join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
    where d.user_id::text = new."patientId" and (s.not_after is null or s.not_after>now())
  loop
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type":"application/json","Accept":"application/json"}'::jsonb,
      body := jsonb_build_object('to',recipient,'title','MedicQ','body','Giliran Anda tiba. Buka MedicQ untuk melihat antrean.',
        'sound','default','channelId','medicq','ttl',120,
        'data', jsonb_build_object('screen','queue-status','kind','queue-call',
          'event',concat('called_',new.id,'_',new."callCount")))
    );
  end loop;
  return new;
exception when others then
  raise warning 'MedicQ: pengiriman push gagal (%)',sqlstate;
  return new;
end $$;
revoke all on function medicq_private.notify_queue_call() from public,anon,authenticated;
drop trigger if exists medicq_queue_push on public.queues;
create trigger medicq_queue_push after update of status,"callCount" on public.queues
for each row when (new.status='CALLED' and
  (old.status is distinct from new.status or old."callCount" is distinct from new."callCount"))
execute function medicq_private.notify_queue_call();
