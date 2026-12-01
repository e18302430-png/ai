create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_admin()
     and coalesce(current_setting('tawaqqa.trusted', true), '') <> '1' then
    new.role := old.role;
    new.plan := old.plan;
    new.paid_until := old.paid_until;
    new.status := old.status;
    new.suspended_reason := old.suspended_reason;
    new.max_devices := old.max_devices;
    new.email := old.email;
    new.provisional_used := old.provisional_used;
  end if;
  new.updated_at := now();
  return new;
end $$;
create or replace function public.grant_provisional_access() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('tawaqqa.trusted', '1', true);
  update public.profiles
     set paid_until = now() + interval '24 hours', provisional_used = true
   where id = new.user_id and not provisional_used and (paid_until is null or paid_until < now());
  perform set_config('tawaqqa.trusted', '', true);
  return new;
end $$;
create or replace function public.set_admin(p_email text, p_admin boolean) returns text
language plpgsql security definer set search_path = public, auth as $$
declare target uuid; admins int;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  select u.id into target from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1;
  if target is null then return 'not_found'; end if;
  if not exists (select 1 from public.profiles where id = target) then return 'not_found'; end if;
  if not p_admin then
    if target = auth.uid() then return 'self'; end if;
    select count(*) into admins from public.profiles where role = 'admin';
    if admins <= 1 then return 'last_admin'; end if;
  end if;
  update public.profiles set role = case when p_admin then 'admin' else 'student' end where id = target;
  return 'ok';
end $$;
revoke execute on function public.set_admin(text, boolean) from public, anon;
grant execute on function public.set_admin(text, boolean) to authenticated;
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is distinct from u.email;
update storage.buckets set file_size_limit = 52428800 where id = 'uploads';  -- 50 ميجا (أقصى حد في Supabase المجاني)
create table if not exists public.book_jobs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  path        text not null,                 -- الملف الأصلي في uploads (بيتمسح أول ما الشغل يخلص)
  name        text not null default '',
  pages       int  not null,
  parts       jsonb not null default '[]',   -- [{from,to,status:'todo'|'done'|'failed',result}]
  lang        text not null default 'ar',
  topic_names jsonb not null default '[]',
  analysis_id text,
  status      text not null default 'running' check (status in ('running','done','failed','cancelled')),
  result      jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists book_jobs_user_idx on public.book_jobs(user_id, created_at desc);
alter table public.book_jobs enable row level security;
drop policy if exists "own book jobs" on public.book_jobs;
create policy "own book jobs" on public.book_jobs for select using (user_id = auth.uid() or public.is_admin());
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
create table if not exists public.whatsapp_link_codes (
  code_hash  text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists wa_codes_user_idx on public.whatsapp_link_codes(user_id, created_at desc);
alter table public.whatsapp_link_codes enable row level security;  -- service role only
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


-- 0015 — ذاكرة محاولات الاختبارات التشخيصية (إضافة فقط، لا تحذف أي بيانات).
create table if not exists public.learning_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  system text not null check (system in ('thanaweya','azhar','bac','university')),
  track text not null default '', subject text not null, lesson text not null default '',
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array'),
  score int check (score is null or score >= 0),
  results jsonb check (results is null or jsonb_typeof(results) = 'array'),
  submitted_at timestamptz, created_at timestamptz not null default now(),
  check (score is null or score <= jsonb_array_length(questions)),
  check (jsonb_array_length(answers) = jsonb_array_length(questions))
);
create index if not exists learning_attempts_user_idx on public.learning_attempts(user_id, created_at desc);
alter table public.learning_attempts enable row level security;
drop policy if exists "own learning attempts" on public.learning_attempts;
create policy "own learning attempts" on public.learning_attempts for select using (user_id = auth.uid() or public.is_admin());
insert into public.app_meta(key, value) values ('schema_version', '15') on conflict (key) do update set value = excluded.value, updated_at = now();
