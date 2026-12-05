-- 0024 — مساعد توقّع على تيليجرام: نفس العقل ونفس المحادثة، باب تالت مجاني ورسمي.
-- Additive only. Run in the Supabase SQL editor after 0023.

-- Verified Telegram link: written ONLY by the server (service role), like whatsapp_links.
create table if not exists public.telegram_links (
  user_id         uuid primary key references auth.users(id) on delete cascade,
  chat_id         text not null unique,      -- Telegram private chat id
  username        text,
  verified_at     timestamptz not null default now(),
  opted_out_at    timestamptz,
  last_inbound_at timestamptz,
  active_analysis text
);
alter table public.telegram_links enable row level security;
drop policy if exists "own tg link" on public.telegram_links;
create policy "own tg link" on public.telegram_links for select using (user_id = auth.uid());

-- Every update once (dedup on update_id) + outbound log for the admin panel.
create table if not exists public.telegram_events (
  id         text primary key,               -- inbound: 'tg:'||update_id; outbound: 'out:tg:'||message_id
  direction  text not null check (direction in ('in','out')),
  chat_id    text,
  user_id    uuid references auth.users(id) on delete set null,
  kind       text not null default 'text',
  status     text not null default 'received',
  error      text,
  created_at timestamptz not null default now()
);
create index if not exists tg_events_time_idx on public.telegram_events(created_at desc);
alter table public.telegram_events enable row level security;  -- service role only

-- The shared academic conversation now has a third channel.
alter table public.academic_messages drop constraint if exists academic_messages_channel_check;
alter table public.academic_messages add constraint academic_messages_channel_check check (channel in ('website','whatsapp','telegram'));

insert into public.app_meta(key, value) values ('schema_version', '24') on conflict (key) do update set value = excluded.value, updated_at = now();
