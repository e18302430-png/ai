-- «🤖 موظف توقّع» + «💬 أوضة الدفعة» v2. Server-only tables (service role); admins can read.
-- Safe to run more than once. Nothing is dropped.

-- What the bot did (shown in the admin card «🤖 موظف توقّع عمل إيه»).
create table if not exists public.ops_actions (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null,
  code       text not null default '',
  user_id    uuid references auth.users(id) on delete set null,
  action     text not null default '',
  ok         boolean not null default true,
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ops_actions_at on public.ops_actions(created_at desc);

-- «do this once»: sweep buckets, spike alerts, one message per student per problem per day.
create table if not exists public.ops_claims (
  key        text primary key check (char_length(key) <= 200),
  created_at timestamptz not null default now()
);

-- Room v2: «🌅 سؤال اليوم» posts and «اسأل دفعتك» from an analysis topic.
alter table public.room_posts add column if not exists kind  text not null default 'question';
alter table public.room_posts add column if not exists topic text not null default '';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'room_posts_kind_check') then
    alter table public.room_posts add constraint room_posts_kind_check check (kind in ('question', 'daily'));
  end if;
end $$;

-- «📊 ملخص الأسبوع»: what each batch struggled with, written by the AI once a week.
create table if not exists public.room_digests (
  room       text not null,
  week       text not null,             -- ISO date of the week's Monday
  summary    text not null,
  topics     jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (room, week)
);

alter table public.ops_actions enable row level security;
alter table public.ops_claims enable row level security;
alter table public.room_digests enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ops_actions' and policyname = 'admin ops actions') then
    create policy "admin ops actions" on public.ops_actions for select using (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'room_digests' and policyname = 'admin room digests') then
    create policy "admin room digests" on public.room_digests for select using (public.is_admin());
  end if;
end $$;

-- Keep the bot's tables small.
delete from public.ops_claims where created_at < now() - interval '14 days';
delete from public.ops_actions where created_at < now() - interval '60 days';

insert into public.app_meta(key, value) values ('schema_version', '32') on conflict (key) do update set value = excluded.value, updated_at = now();

-- ✅ Check: should return 3 rows, all «ok»
select t as "الحاجة", case when to_regclass('public.' || t) is not null then 'ok' else 'missing' end as "الحالة"
from unnest(array['ops_actions', 'ops_claims', 'room_digests']) as t;
