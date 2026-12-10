-- Run AFTER 0032. «📬 مفيش سؤال يضيع» + «📬 صندوق توقّع» + «⚡ إجابات جاهزة». Server-only tables (service role); admins can read.
-- Safe to run more than once. Nothing is dropped.

-- A question every AI failed on at that moment: answered later by «🤖 موظف توقّع», sent on Telegram and in the app.
create table if not exists public.ai_queue (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('tutor', 'ask')),
  question    text not null,
  payload     jsonb not null default '{}'::jsonb,
  status      text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  tries       int not null default 0,
  answer      text,
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  seen_at     timestamptz
);
create index if not exists ai_queue_pending on public.ai_queue(created_at) where status = 'pending';
create index if not exists ai_queue_user on public.ai_queue(user_id, created_at desc);

-- The same first question in the same batch + subject: answered instantly, free, without calling the AI.
create table if not exists public.ai_cache (
  key        text primary key check (char_length(key) <= 600),
  answer     text not null,
  hits       int not null default 0,
  created_at timestamptz not null default now()
);

-- «📬 صندوق توقّع»: the bot's messages also live in the app (for students without Telegram); dismissed ones get seen_at.
alter table public.ops_actions add column if not exists seen_at timestamptz;
create index if not exists ops_actions_user on public.ops_actions(user_id, created_at desc);

alter table public.ai_queue enable row level security;
alter table public.ai_cache enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ai_queue' and policyname = 'admin ai queue') then
    create policy "admin ai queue" on public.ai_queue for select using (public.is_admin());
  end if;
end $$;

delete from public.ai_cache where created_at < now() - interval '30 days';
delete from public.ai_queue where created_at < now() - interval '30 days';

insert into public.app_meta(key, value) values ('schema_version', '33') on conflict (key) do update set value = excluded.value, updated_at = now();

-- Check: should list both tables.
select table_name from information_schema.tables where table_schema = 'public' and table_name in ('ai_queue', 'ai_cache');
