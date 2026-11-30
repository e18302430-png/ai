-- كل قاعدة بيانات «توقّع» في ملف واحد: الصقه كله في Supabase → SQL Editor → Run (مرة واحدة على مشروع جديد).
-- اتجرّب على Postgres 16 فاضي وبيشتغل مرة واحدة من غير أخطاء. الملفات المنفصلة في migrations/ لو احتجت.

-- ═════ 0001_init.sql ═════
-- Tawaqqa — Supabase schema. Run in the Supabase SQL editor (or `supabase db push`).
-- Auth: Google via Supabase Auth. Every table has Row Level Security on.

-- ───────────────────────── profiles ─────────────────────────
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text,
  full_name     text,
  avatar_url    text,
  -- Egyptian mobile in E.164: +20 then 10/11/12/15 then 8 digits. Required before using the platform.
  whatsapp      text check (whatsapp is null or whatsapp ~ '^\+201[0125][0-9]{8}$'),
  whatsapp_consent boolean not null default false,
  level         text check (level in ('thanaweya','university')),
  track         text,
  lang          text not null default 'ar' check (lang in ('ar','en')),
  role          text not null default 'student' check (role in ('student','admin')),
  plan          text not null default 'free',
  paid_until    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Create a profile row automatically on first Google sign-in.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
          new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Students may edit their own profile but never role / plan / paid_until.
create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    new.role := old.role;
    new.plan := old.plan;
    new.paid_until := old.paid_until;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_fields();

alter table public.profiles enable row level security;
create policy "own profile read"   on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "own profile update" on public.profiles for update using (id = auth.uid() or public.is_admin());

-- ───────────────────────── analyses ─────────────────────────
create table if not exists public.analyses (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  subject     text not null,
  result      jsonb not null,
  mastery     jsonb not null default '{}'::jsonb,
  done        jsonb not null default '{}'::jsonb,
  exam_date   date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists analyses_user_idx on public.analyses(user_id, created_at desc);
alter table public.analyses enable row level security;
create policy "own analyses read"   on public.analyses for select using (user_id = auth.uid());
create policy "own analyses update" on public.analyses for update using (user_id = auth.uid());
create policy "own analyses delete" on public.analyses for delete using (user_id = auth.uid());
-- Inserts happen server-side (service role) after a successful AI run.

-- ───────────────────────── usage (free quota) ─────────────────────────
create table if not exists public.usage (
  user_id  uuid not null references auth.users(id) on delete cascade,
  month    text not null,           -- 'YYYY-MM'
  used     int  not null default 0,
  primary key (user_id, month)
);
alter table public.usage enable row level security;
create policy "own usage read" on public.usage for select using (user_id = auth.uid() or public.is_admin());

-- Atomic "reserve one analysis" used by the API (service role).
create or replace function public.reserve_analysis(p_user uuid, p_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare m text := to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM'); paid boolean; n int;
begin
  select coalesce(paid_until > now(), false) into paid from public.profiles where id = p_user;
  insert into public.usage(user_id, month, used) values (p_user, m, 0) on conflict do nothing;
  if paid then
    update public.usage set used = used + 1 where user_id = p_user and month = m;
    return true;
  end if;
  update public.usage set used = used + 1 where user_id = p_user and month = m and used < p_limit returning used into n;
  return n is not null;
end $$;
create or replace function public.refund_analysis(p_user uuid) returns void
language sql security definer set search_path = public as $$
  update public.usage set used = greatest(0, used - 1)
  where user_id = p_user and month = to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM');
$$;
revoke execute on function public.reserve_analysis(uuid,int) from public, anon, authenticated;
revoke execute on function public.refund_analysis(uuid) from public, anon, authenticated;

-- ───────────────────────── payments ─────────────────────────
create table if not exists public.payments (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  plan_code     text not null check (plan_code in ('exam_pass','monthly','term','thanaweya_year')),
  amount_egp    int  not null check (amount_egp > 0),
  method        text not null check (method in ('vodafone_cash','instapay','paymob','other')),
  sender_phone  text,
  reference     text,
  receipt_path  text,
  status        text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note    text,
  reviewed_by   uuid references auth.users(id),
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists payments_status_idx on public.payments(status, created_at desc);
alter table public.payments enable row level security;
create policy "own payments read"   on public.payments for select using (user_id = auth.uid() or public.is_admin());
create policy "own payments insert" on public.payments for insert with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null);
create policy "admin payments update" on public.payments for update using (public.is_admin());

-- Approving a payment extends the subscription (admin only, atomic).
create or replace function public.approve_payment(p_id uuid, p_days int, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid; code text;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  update public.payments set status = 'approved', admin_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_id and status = 'pending' returning user_id, plan_code into uid, code;
  if uid is null then raise exception 'payment not pending'; end if;
  update public.profiles
     set plan = code,
         paid_until = greatest(coalesce(paid_until, now()), now()) + make_interval(days => p_days)
   where id = uid;
end $$;
create or replace function public.reject_payment(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  update public.payments set status = 'rejected', admin_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_id and status = 'pending';
end $$;

-- ───────────────────────── support tickets (incl. AI content reports) ─────────────────────────
create table if not exists public.tickets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  category     text not null check (category in ('bug','payment','analysis','content_report','suggestion','other')),
  message      text not null check (char_length(message) between 3 and 4000),
  context      jsonb not null default '{}'::jsonb,   -- page, analysis id, reported content…
  status       text not null default 'open' check (status in ('open','answered','closed')),
  admin_reply  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists tickets_status_idx on public.tickets(status, created_at desc);
alter table public.tickets enable row level security;
create policy "own tickets read"   on public.tickets for select using (user_id = auth.uid() or public.is_admin());
create policy "own tickets insert" on public.tickets for insert with check (user_id = auth.uid() and status = 'open' and admin_reply is null);
create policy "admin tickets update" on public.tickets for update using (public.is_admin());

-- ───────────────────────── "what students say": post-exam feedback ─────────────────────────
create table if not exists public.exam_feedback (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  analysis_id   uuid references public.analyses(id) on delete set null,
  subject       text not null,
  rating        int  not null check (rating between 1 and 5),
  topics_hit    int  check (topics_hit >= 0),     -- how many of the top-5 predicted topics came in the exam
  comment       text check (char_length(comment) <= 1000),
  public_ok     boolean not null default false,   -- student agrees it may be shown as a testimonial
  approved      boolean not null default false,   -- admin approved for public display
  created_at    timestamptz not null default now()
);
alter table public.exam_feedback enable row level security;
create policy "own feedback"        on public.exam_feedback for select using (user_id = auth.uid() or public.is_admin());
create policy "own feedback insert" on public.exam_feedback for insert with check (user_id = auth.uid() and approved = false);
create policy "admin feedback update" on public.exam_feedback for update using (public.is_admin());

-- Public testimonials (first name only) for the landing page.
create or replace view public.testimonials with (security_invoker = false) as
  select f.id, split_part(coalesce(p.full_name, ''), ' ', 1) as first_name, f.subject, f.rating, f.topics_hit, f.comment, f.created_at
  from public.exam_feedback f join public.profiles p on p.id = f.user_id
  where f.approved and f.public_ok;
grant select on public.testimonials to anon, authenticated;

-- ───────────────────────── storage ─────────────────────────
-- uploads: lecture/exam files, deleted right after analysis. receipts: payment screenshots.
insert into storage.buckets (id, name, public) values ('uploads','uploads', false) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('receipts','receipts', false) on conflict do nothing;

create policy "own uploads write" on storage.objects for insert to authenticated
  with check (bucket_id in ('uploads','receipts') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own uploads read" on storage.objects for select to authenticated
  using ((bucket_id in ('uploads','receipts') and (storage.foldername(name))[1] = auth.uid()::text)
         or (bucket_id = 'receipts' and public.is_admin()));
create policy "own uploads delete" on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);

-- After signing in once, make yourself admin:
--   update public.profiles set role = 'admin' where email = 'YOUR_GOOGLE_EMAIL';

-- ───────────────────────── class challenges («تحدّي الدفعة») ─────────────────────────
-- Accessed only through the API (service role): answers never reach the browser before submission.
create table if not exists public.challenges (
  id           text primary key,                 -- short code used in the share link
  owner_id     uuid not null references auth.users(id) on delete cascade,
  subject      text not null,
  title        text not null,
  questions    jsonb not null,                   -- includes correct answers; never exposed directly
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '30 days'
);
create table if not exists public.challenge_attempts (
  id            uuid primary key default gen_random_uuid(),
  challenge_id  text not null references public.challenges(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 40),
  score         int not null,
  total         int not null,
  seconds       int,
  created_at    timestamptz not null default now()
);
create index if not exists attempts_board_idx on public.challenge_attempts(challenge_id, score desc, seconds asc);
alter table public.challenges enable row level security;
alter table public.challenge_attempts enable row level security;
create policy "owner reads own challenges" on public.challenges for select using (owner_id = auth.uid());

-- ───────────────────────── parent weekly report («فلوسك راحت فين؟») ─────────────────────────
alter table public.profiles add column if not exists parent_whatsapp text
  check (parent_whatsapp is null or parent_whatsapp ~ '^\+201[0125][0-9]{8}$');
alter table public.profiles add column if not exists parent_consent boolean not null default false;

-- ═════ 0002_single_plan_tutor_schedule.sql ═════
-- Tawaqqa 0002: one all-inclusive plan, trial + fair-use counters, AI tutor, flashcards,
-- lecture/exam schedule and email reminders. Run after 0001.

-- ───────── single plan ─────────
alter table public.payments drop constraint if exists payments_plan_code_check;
alter table public.payments add constraint payments_plan_code_check check (plan_code in ('all','exam_pass','monthly','term','thanaweya_year'));

-- ───────── usage counters per feature ─────────
-- Free users: lifetime trial bucket ('trial'). Paid users: monthly fair-use bucket ('YYYY-MM').
create table if not exists public.usage_counters (
  user_id  uuid not null references auth.users(id) on delete cascade,
  kind     text not null check (kind in ('analysis','tutor','scan')),
  period   text not null,
  used     int  not null default 0,
  primary key (user_id, kind, period)
);
alter table public.usage_counters enable row level security;
create policy "own counters read" on public.usage_counters for select using (user_id = auth.uid() or public.is_admin());

-- Academic terms: T1 = Aug→Jan, T2 = Feb→Jul (Cairo time). The subscription is "250 EGP for the whole term".
create or replace function public.term_key(ts timestamptz default now()) returns text
language sql stable as $$
  select case when extract(month from ts at time zone 'Africa/Cairo') between 2 and 7
              then 'T2-' || (extract(year from ts at time zone 'Africa/Cairo')::int - 1)
              else 'T1-' || (extract(year from ts at time zone 'Africa/Cairo')::int - case when extract(month from ts at time zone 'Africa/Cairo') = 1 then 1 else 0 end)
         end;
$$;

-- Period for a counter: free users → lifetime 'trial'; subscribers → per term, tutor per day.
create or replace function public.usage_period(p_user uuid, p_kind text) returns text
language plpgsql stable security definer set search_path = public as $$
declare paid boolean;
begin
  select coalesce(paid_until > now(), false) into paid from public.profiles where id = p_user;
  if not paid then return 'trial'; end if;
  if p_kind = 'tutor' then return to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM-DD'); end if;
  return public.term_key();
end $$;

create or replace function public.consume_usage(p_user uuid, p_kind text, p_free_limit int, p_paid_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare per text := public.usage_period(p_user, p_kind); lim int; n int;
begin
  lim := case when per = 'trial' then p_free_limit else p_paid_limit end;
  insert into public.usage_counters(user_id, kind, period, used) values (p_user, p_kind, per, 0) on conflict do nothing;
  update public.usage_counters set used = used + 1
   where user_id = p_user and kind = p_kind and period = per and used < lim
   returning used into n;
  return n is not null;
end $$;

create or replace function public.refund_usage(p_user uuid, p_kind text) returns void
language sql security definer set search_path = public as $$
  update public.usage_counters set used = greatest(0, used - 1)
   where user_id = p_user and kind = p_kind and period = public.usage_period(p_user, p_kind);
$$;
revoke execute on function public.consume_usage(uuid,text,int,int) from public, anon, authenticated;
revoke execute on function public.refund_usage(uuid,text) from public, anon, authenticated;

-- ───────── flashcards progress (spaced repetition state per card, stored with the analysis) ─────────
alter table public.analyses add column if not exists srs jsonb not null default '{}'::jsonb;

-- ───────── schedule: weekly lectures + exams ─────────
create table if not exists public.lectures (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  subject     text not null check (char_length(subject) between 1 and 120),
  weekday     int  not null check (weekday between 0 and 6),      -- 0 = Sunday … 6 = Saturday (Cairo)
  start_time  time not null,
  place       text,
  remind_min  int  not null default 60 check (remind_min between 0 and 1440),
  created_at  timestamptz not null default now()
);
create table if not exists public.exams (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  subject     text not null check (char_length(subject) between 1 and 120),
  exam_at     timestamptz not null,
  place       text,
  analysis_id uuid references public.analyses(id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table public.lectures enable row level security;
alter table public.exams enable row level security;
create policy "own lectures" on public.lectures for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own exams"    on public.exams    for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Email preferences (all on by default; one click to turn off).
alter table public.profiles add column if not exists email_lectures boolean not null default true;
alter table public.profiles add column if not exists email_exams    boolean not null default true;
alter table public.profiles add column if not exists email_daily    boolean not null default true;
alter table public.profiles add column if not exists email_weekly   boolean not null default true;

-- Sent-log so each reminder goes out exactly once (written by the cron, service role).
create table if not exists public.reminders_sent (
  key      text primary key,          -- e.g. lecture:<id>:2026-12-01 / exam:<id>:d3 / daily:<uid>:2026-12-01
  user_id  uuid not null references auth.users(id) on delete cascade,
  sent_at  timestamptz not null default now()
);
alter table public.reminders_sent enable row level security;

revoke execute on function public.usage_period(uuid,text) from public, anon, authenticated;

-- Approve a "whole term" payment: active until the end of the current term
-- (31 Jan / 31 Jul); within 14 days of the end it covers the next term too.
create or replace function public.term_end(ts timestamptz default now()) returns timestamptz
language plpgsql stable as $$
declare d date := (ts at time zone 'Africa/Cairo')::date; y int := extract(year from d); e date;
begin
  if extract(month from d) between 2 and 7 then e := make_date(y, 7, 31);
  elsif extract(month from d) = 1 then e := make_date(y, 1, 31);
  else e := make_date(y + 1, 1, 31); end if;
  if e - d < 14 then
    e := case when extract(month from e) = 1 then make_date(extract(year from e)::int, 7, 31) else make_date(extract(year from e)::int + 1, 1, 31) end;
  end if;
  return (e::timestamp + time '23:59:59') at time zone 'Africa/Cairo';
end $$;

create or replace function public.approve_term_payment(p_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  update public.payments set status = 'approved', admin_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_id and status = 'pending' returning user_id into uid;
  if uid is null then raise exception 'payment not pending'; end if;
  update public.profiles set plan = 'all', paid_until = greatest(coalesce(paid_until, now()), public.term_end()) where id = uid;
end $$;

-- Minors (critics panel): age bracket + guardian consent.
alter table public.profiles add column if not exists is_minor boolean;
alter table public.profiles add column if not exists guardian_consent boolean not null default false;

-- 7-day refund promise, once per student.
alter table public.payments add column if not exists refunded boolean not null default false;

-- ═════ 0003_suggestions_focus.sql ═════
-- Tawaqqa 0003: public suggestions board («صوتك بيفرق») + focus sessions. Run after 0002.

create table if not exists public.suggestions (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid references auth.users(id) on delete set null,   -- null for parents without an account
  author_name  text not null check (char_length(author_name) between 1 and 40),
  role         text not null check (role in ('student','parent','teacher','other')),
  category     text not null check (category in ('feature','tool','content','bug','other')),
  title        text not null check (char_length(title) between 4 and 120),
  body         text check (char_length(body) <= 1500),
  status       text not null default 'new' check (status in ('new','reviewing','planned','done','declined')),
  admin_reply  text,
  votes        int  not null default 0,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists suggestions_top_idx on public.suggestions(hidden, votes desc, created_at desc);
create table if not exists public.suggestion_votes (
  suggestion_id uuid not null references public.suggestions(id) on delete cascade,
  voter         text not null,          -- user id, or a hash of device id + IP for visitors
  created_at    timestamptz not null default now(),
  primary key (suggestion_id, voter)
);
alter table public.suggestions enable row level security;
alter table public.suggestion_votes enable row level security;
-- Reads/writes go through the API (service role); admins moderate directly.
create policy "admin suggestions" on public.suggestions for all using (public.is_admin()) with check (public.is_admin());

-- Focus sessions (Pomodoro) for study-time stats and streaks.
create table if not exists public.focus_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  subject     text,
  minutes     int  not null check (minutes between 1 and 240),
  started_at  timestamptz not null default now()
);
create index if not exists focus_user_idx on public.focus_sessions(user_id, started_at desc);
alter table public.focus_sessions enable row level security;
create policy "own focus" on public.focus_sessions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────── free tutor: 5 welcome questions, then 1 per day (docs/experts/11) ─────────
alter table public.usage_counters drop constraint if exists usage_counters_kind_check;
alter table public.usage_counters add constraint usage_counters_kind_check check (kind in ('analysis','tutor','scan','tutor_daily'));

create or replace function public.usage_period(p_user uuid, p_kind text) returns text
language plpgsql stable security definer set search_path = public as $$
declare paid boolean;
begin
  if p_kind = 'tutor_daily' then return to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM-DD'); end if;
  select coalesce(paid_until > now(), false) into paid from public.profiles where id = p_user;
  if not paid then return 'trial'; end if;
  if p_kind = 'tutor' then return to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM-DD'); end if;
  return public.term_key();
end $$;

-- ───────── instant access while the receipt is reviewed (once per student, 24h) ─────────
alter table public.profiles add column if not exists provisional_used boolean not null default false;

create or replace function public.grant_provisional_access() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
     set paid_until = now() + interval '24 hours', provisional_used = true
   where id = new.user_id and not provisional_used and (paid_until is null or paid_until < now());
  return new;
end $$;
drop trigger if exists payments_provisional on public.payments;
create trigger payments_provisional after insert on public.payments
  for each row execute function public.grant_provisional_access();

-- A rejected receipt ends the provisional access immediately.
create or replace function public.reject_payment(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  update public.payments set status = 'rejected', admin_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_id and status = 'pending' returning user_id into uid;
  if uid is not null then
    update public.profiles set paid_until = now()
     where id = uid and paid_until <= now() + interval '24 hours'
       and not exists (select 1 from public.payments where user_id = uid and status = 'approved');
  end if;
end $$;

-- ═════ 0004_bank_qbank_book_grade.sql ═════
-- Tawaqqa 0004: shared exam bank (per university / faculty / subject / professor, incl. official
-- ministry papers), question banks, textbook summaries and handwritten-answer grading counters.

alter table public.usage_counters drop constraint if exists usage_counters_kind_check;
alter table public.usage_counters add constraint usage_counters_kind_check
  check (kind in ('analysis','tutor','scan','tutor_daily','qbank','book','grade'));

create table if not exists public.exam_bank (
  id            uuid primary key default gen_random_uuid(),
  uploader_id   uuid references auth.users(id) on delete set null,
  level         text not null check (level in ('thanaweya','university')),
  university_id text,                    -- catalog id (null for thanaweya)
  faculty_id    text,                    -- catalog id (null for thanaweya)
  track         text,                    -- thanaweya grade/track label
  subject       text not null check (char_length(subject) between 1 and 160),
  subject_key   text not null,           -- normalised for search
  professor     text,
  year          text not null check (char_length(year) between 2 and 20),
  term          text,                    -- midterm / final / first term …
  storage_path  text not null,
  mimetype      text not null,
  bytes         int  not null default 0,
  official      boolean not null default false,  -- ministry / official papers (admin-flagged)
  status        text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note    text,
  uses          int not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists bank_search_idx on public.exam_bank(status, level, university_id, faculty_id, subject_key);
alter table public.exam_bank enable row level security;
-- Listing / downloading goes through the API (service role); admins moderate directly.
create policy "admin bank" on public.exam_bank for all using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public) values ('bank','bank', false) on conflict do nothing;
create policy "bank upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'bank' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "bank admin read" on storage.objects for select to authenticated
  using (bucket_id = 'bank' and public.is_admin());

-- Saved question-bank sets, book guides and grading history per analysis.
alter table public.analyses add column if not exists extras jsonb not null default '{}'::jsonb;

-- ═════ 0005_lecture_audio.sql ═════
-- 0005 — recorded lectures («سجّل المحاضرة»): new usage kind 'audio', and audio files in the uploads bucket.
alter table public.usage_counters drop constraint if exists usage_counters_kind_check;
alter table public.usage_counters add constraint usage_counters_kind_check
  check (kind in ('analysis','tutor','scan','tutor_daily','qbank','book','grade','audio'));

-- Audio recordings are up to 25 MB (the browser uploads them straight to Storage; the API
-- downloads, transcribes and deletes them). Raise the bucket's per-file limit and allow audio types.
update storage.buckets
   set file_size_limit = 26214400,
       allowed_mime_types = null
 where id = 'uploads';

-- ═════ 0006_course_library.sql ═════
-- 0006 — «مكتبة المادة»: the exam bank becomes a full course library per
-- university / faculty / subject: past exams + lecture files + official syllabus + summaries.
alter table public.exam_bank add column if not exists kind text not null default 'exam'
  check (kind in ('exam','lecture','syllabus','notes'));
drop index if exists bank_search_idx;
create index if not exists bank_search_idx on public.exam_bank(status, level, university_id, faculty_id, kind, subject_key);

-- ═════ 0007_voice_podcast.sql ═════
-- 0007 — human-voice lecture podcasts: new usage kind 'voice'.
alter table public.usage_counters drop constraint if exists usage_counters_kind_check;
alter table public.usage_counters add constraint usage_counters_kind_check
  check (kind in ('analysis','tutor','scan','tutor_daily','qbank','book','grade','audio','voice'));

