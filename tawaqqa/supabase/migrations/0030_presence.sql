-- «🟢 مين أونلاين دلوقتي»: one row per device that has the app open, refreshed every minute while the
-- tab is visible. The admin sees who is online right now, on which page, since when.
-- Written by the server only (service role). Safe to run more than once. Nothing is dropped.

create table if not exists public.presence (
  visitor    text primary key check (char_length(visitor) between 4 and 64),
  user_id    uuid references auth.users(id) on delete cascade,
  path       text not null default '',
  device     text not null default '',
  started_at timestamptz not null default now(),   -- start of this sitting (resets after 10 min away)
  last_seen  timestamptz not null default now()
);
create index if not exists presence_seen on public.presence(last_seen desc);
alter table public.presence enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'presence' and policyname = 'admin presence') then
    create policy "admin presence" on public.presence for select using (public.is_admin());
  end if;
end $$;

create or replace function public.touch_presence(p_visitor text, p_user uuid, p_path text, p_device text)
returns void language sql security definer set search_path = public as $$
  insert into public.presence as p (visitor, user_id, path, device)
  values (left(p_visitor, 64), p_user, left(coalesce(p_path, ''), 120), left(coalesce(p_device, ''), 20))
  on conflict (visitor) do update set
    user_id    = coalesce(excluded.user_id, p.user_id),
    path       = case when excluded.path <> '' then excluded.path else p.path end,
    device     = excluded.device,
    started_at = case when p.last_seen < now() - interval '10 minutes' then now() else p.started_at end,
    last_seen  = now();
$$;
revoke execute on function public.touch_presence(text, uuid, text, text) from public, anon, authenticated;

-- Old rows are useless after a day: keep the table tiny.
delete from public.presence where last_seen < now() - interval '2 days';

insert into public.app_meta(key, value) values ('schema_version', '30') on conflict (key) do update set value = excluded.value, updated_at = now();

-- ✅ Check: should return «presence | ok»
select 'presence' as "الحاجة", case when to_regclass('public.presence') is not null then 'ok' else 'missing' end as "الحالة";
