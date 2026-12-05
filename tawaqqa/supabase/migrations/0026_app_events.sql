-- «📈 الزيارات ومشاكل الطلاب»: every visit (signed in or not) and every problem a student hits
-- (failed analysis, server error, app crash…), for the admin dashboard. Written by the server only.
-- Safe to run more than once. Nothing is dropped.

create table if not exists public.app_events (
  id         bigserial primary key,
  kind       text not null check (kind in ('visit', 'problem')),
  visitor    text not null check (char_length(visitor) between 4 and 64),   -- random id kept on the device
  user_id    uuid references auth.users(id) on delete set null,
  path       text not null default '',
  code       text not null default '',                                        -- problem code (e.g. timeout, network)
  detail     jsonb not null default '{}'::jsonb,
  device     text not null default '',                                        -- mobile / desktop / app
  created_at timestamptz not null default now()
);
create index if not exists app_events_kind_time on public.app_events(kind, created_at desc);
create index if not exists app_events_visitor on public.app_events(visitor, created_at desc);
alter table public.app_events enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_events' and policyname = 'admin app_events') then
    create policy "admin app_events" on public.app_events for select using (public.is_admin());
  end if;
end $$;

-- ✅ Check: should return one row «app_events | ok»
select 'app_events' as "table", case when to_regclass('public.app_events') is not null then 'ok' else 'missing' end as status;
