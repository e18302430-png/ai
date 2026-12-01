-- 0014 — «عقل واحد، بابين»: محادثة أكاديمية واحدة بين الموقع وواتساب + ربط رقم واتساب موثّق.
-- Additive only (no existing table changed). Down script: migrations/0014_down.sql

-- Which migrations ran (shown in /api/health so we never guess again).
create table if not exists public.app_meta (key text primary key, value text not null, updated_at timestamptz not null default now());
alter table public.app_meta enable row level security;  -- service role only
insert into public.app_meta(key, value) values ('schema_version', '14') on conflict (key) do update set value = excluded.value, updated_at = now();

create table if not exists public.academic_conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  analysis_id text,                       -- the course (analysis) this conversation is about, if any
  title       text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists acad_conv_user_idx on public.academic_conversations(user_id, updated_at desc);
alter table public.academic_conversations enable row level security;
drop policy if exists "own conversations" on public.academic_conversations;
create policy "own conversations" on public.academic_conversations for select using (user_id = auth.uid());
drop policy if exists "own conversations delete" on public.academic_conversations;
create policy "own conversations delete" on public.academic_conversations for delete using (user_id = auth.uid());

create table if not exists public.academic_messages (
  id              bigserial primary key,
  conversation_id uuid not null references public.academic_conversations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  role            text not null check (role in ('user','assistant')),
  channel         text not null check (channel in ('website','whatsapp')),
  content         text not null,
  provider_id     text,                    -- WhatsApp message id (wamid)
  status          text not null default 'ok', -- ok | sent | delivered | read | failed
  refs            jsonb not null default '[]',
  created_at      timestamptz not null default now()
);
create index if not exists acad_msg_conv_idx on public.academic_messages(conversation_id, created_at);
create unique index if not exists acad_msg_provider_uq on public.academic_messages(provider_id) where provider_id is not null;
alter table public.academic_messages enable row level security;
drop policy if exists "own messages" on public.academic_messages;
create policy "own messages" on public.academic_messages for select using (user_id = auth.uid());

-- Verified WhatsApp link: written ONLY by the server (service role). profiles.whatsapp stays an unverified contact field.
create table if not exists public.whatsapp_links (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  phone          text not null unique,      -- E.164 digits, e.g. 201001234567
  verified_at    timestamptz not null default now(),
  opted_out_at   timestamptz,
  last_inbound_at timestamptz,              -- starts Meta's 24h customer-service window
  active_conversation uuid references public.academic_conversations(id) on delete set null,
  active_analysis text
);
alter table public.whatsapp_links enable row level security;
drop policy if exists "own wa link" on public.whatsapp_links;
create policy "own wa link" on public.whatsapp_links for select using (user_id = auth.uid());

-- One-time link codes: the student SENDS this code to the business number (user-initiated → no template needed).
create table if not exists public.whatsapp_link_codes (
  code_hash  text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists wa_codes_user_idx on public.whatsapp_link_codes(user_id, created_at desc);
alter table public.whatsapp_link_codes enable row level security;  -- service role only

-- Every webhook event once (dedup on Meta's id) + outbound log for the admin panel.
create table if not exists public.whatsapp_events (
  id          text primary key,             -- inbound: wamid; outbound: 'out:'||wamid; status: 'st:'||wamid||':'||status
  direction   text not null check (direction in ('in','out','status')),
  phone       text,
  user_id     uuid references auth.users(id) on delete set null,
  kind        text not null default 'text',
  status      text not null default 'received',
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists wa_events_time_idx on public.whatsapp_events(created_at desc);
alter table public.whatsapp_events enable row level security;
drop policy if exists "admin wa events" on public.whatsapp_events;
create policy "admin wa events" on public.whatsapp_events for select using (public.is_admin());
