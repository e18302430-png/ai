-- كل قاعدة بيانات «توقّع» في ملف واحد: الصقه كله في Supabase → SQL Editor → Run.
-- آمن تشغّله أكتر من مرة (اتجرّب مرتين ورا بعض على Postgres 16، ومن حالة متنفّذ فيها جزء).

create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text,
  full_name     text,
  avatar_url    text,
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
drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles for update using (id = auth.uid() or public.is_admin());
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
drop policy if exists "own analyses read" on public.analyses;
create policy "own analyses read" on public.analyses for select using (user_id = auth.uid());
drop policy if exists "own analyses update" on public.analyses;
create policy "own analyses update" on public.analyses for update using (user_id = auth.uid());
drop policy if exists "own analyses delete" on public.analyses;
create policy "own analyses delete" on public.analyses for delete using (user_id = auth.uid());
create table if not exists public.usage (
  user_id  uuid not null references auth.users(id) on delete cascade,
  month    text not null,           -- 'YYYY-MM'
  used     int  not null default 0,
  primary key (user_id, month)
);
alter table public.usage enable row level security;
drop policy if exists "own usage read" on public.usage;
create policy "own usage read" on public.usage for select using (user_id = auth.uid() or public.is_admin());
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
drop policy if exists "own payments read" on public.payments;
create policy "own payments read" on public.payments for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "own payments insert" on public.payments;
create policy "own payments insert" on public.payments for insert with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null);
drop policy if exists "admin payments update" on public.payments;
create policy "admin payments update" on public.payments for update using (public.is_admin());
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
drop policy if exists "own tickets read" on public.tickets;
create policy "own tickets read" on public.tickets for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "own tickets insert" on public.tickets;
create policy "own tickets insert" on public.tickets for insert with check (user_id = auth.uid() and status = 'open' and admin_reply is null);
drop policy if exists "admin tickets update" on public.tickets;
create policy "admin tickets update" on public.tickets for update using (public.is_admin());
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
drop policy if exists "own feedback" on public.exam_feedback;
create policy "own feedback" on public.exam_feedback for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "own feedback insert" on public.exam_feedback;
create policy "own feedback insert" on public.exam_feedback for insert with check (user_id = auth.uid() and approved = false);
drop policy if exists "admin feedback update" on public.exam_feedback;
create policy "admin feedback update" on public.exam_feedback for update using (public.is_admin());
create or replace view public.testimonials with (security_invoker = false) as
  select f.id, split_part(coalesce(p.full_name, ''), ' ', 1) as first_name, f.subject, f.rating, f.topics_hit, f.comment, f.created_at
  from public.exam_feedback f join public.profiles p on p.id = f.user_id
  where f.approved and f.public_ok;
grant select on public.testimonials to anon, authenticated;
insert into storage.buckets (id, name, public) values ('uploads','uploads', false) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('receipts','receipts', false) on conflict do nothing;
drop policy if exists "own uploads write" on storage.objects;
create policy "own uploads write" on storage.objects for insert to authenticated
  with check (bucket_id in ('uploads','receipts') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own uploads read" on storage.objects;
create policy "own uploads read" on storage.objects for select to authenticated
  using ((bucket_id in ('uploads','receipts') and (storage.foldername(name))[1] = auth.uid()::text)
         or (bucket_id = 'receipts' and public.is_admin()));
drop policy if exists "own uploads delete" on storage.objects;
create policy "own uploads delete" on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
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
drop policy if exists "owner reads own challenges" on public.challenges;
create policy "owner reads own challenges" on public.challenges for select using (owner_id = auth.uid());
alter table public.profiles add column if not exists parent_whatsapp text
  check (parent_whatsapp is null or parent_whatsapp ~ '^\+201[0125][0-9]{8}$');
alter table public.profiles add column if not exists parent_consent boolean not null default false;
alter table public.payments drop constraint if exists payments_plan_code_check;
alter table public.payments add constraint payments_plan_code_check check (plan_code in ('all','exam_pass','monthly','term','thanaweya_year'));
create table if not exists public.usage_counters (
  user_id  uuid not null references auth.users(id) on delete cascade,
  kind     text not null check (kind in ('analysis','tutor','scan')),
  period   text not null,
  used     int  not null default 0,
  primary key (user_id, kind, period)
);
alter table public.usage_counters enable row level security;
drop policy if exists "own counters read" on public.usage_counters;
create policy "own counters read" on public.usage_counters for select using (user_id = auth.uid() or public.is_admin());
create or replace function public.term_key(ts timestamptz default now()) returns text
language sql stable as $$
  select case when extract(month from ts at time zone 'Africa/Cairo') between 2 and 7
              then 'T2-' || (extract(year from ts at time zone 'Africa/Cairo')::int - 1)
              else 'T1-' || (extract(year from ts at time zone 'Africa/Cairo')::int - case when extract(month from ts at time zone 'Africa/Cairo') = 1 then 1 else 0 end)
         end;
$$;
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
alter table public.analyses add column if not exists srs jsonb not null default '{}'::jsonb;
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
drop policy if exists "own lectures" on public.lectures;
create policy "own lectures" on public.lectures for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own exams" on public.exams;
create policy "own exams" on public.exams    for all using (user_id = auth.uid()) with check (user_id = auth.uid());
alter table public.profiles add column if not exists email_lectures boolean not null default true;
alter table public.profiles add column if not exists email_exams    boolean not null default true;
alter table public.profiles add column if not exists email_daily    boolean not null default true;
alter table public.profiles add column if not exists email_weekly   boolean not null default true;
create table if not exists public.reminders_sent (
  key      text primary key,          -- e.g. lecture:<id>:2026-12-01 / exam:<id>:d3 / daily:<uid>:2026-12-01
  user_id  uuid not null references auth.users(id) on delete cascade,
  sent_at  timestamptz not null default now()
);
alter table public.reminders_sent enable row level security;
revoke execute on function public.usage_period(uuid,text) from public, anon, authenticated;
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
alter table public.profiles add column if not exists is_minor boolean;
alter table public.profiles add column if not exists guardian_consent boolean not null default false;
alter table public.payments add column if not exists refunded boolean not null default false;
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
drop policy if exists "admin suggestions" on public.suggestions;
create policy "admin suggestions" on public.suggestions for all using (public.is_admin()) with check (public.is_admin());
create table if not exists public.focus_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  subject     text,
  minutes     int  not null check (minutes between 1 and 240),
  started_at  timestamptz not null default now()
);
create index if not exists focus_user_idx on public.focus_sessions(user_id, started_at desc);
alter table public.focus_sessions enable row level security;
drop policy if exists "own focus" on public.focus_sessions;
create policy "own focus" on public.focus_sessions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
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
drop policy if exists "admin bank" on public.exam_bank;
create policy "admin bank" on public.exam_bank for all using (public.is_admin()) with check (public.is_admin());
insert into storage.buckets (id, name, public) values ('bank','bank', false) on conflict do nothing;
drop policy if exists "bank upload own folder" on storage.objects;
create policy "bank upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'bank' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "bank admin read" on storage.objects;
create policy "bank admin read" on storage.objects for select to authenticated
  using (bucket_id = 'bank' and public.is_admin());
alter table public.analyses add column if not exists extras jsonb not null default '{}'::jsonb;
alter table public.usage_counters drop constraint if exists usage_counters_kind_check;
alter table public.usage_counters add constraint usage_counters_kind_check
  check (kind in ('analysis','tutor','scan','tutor_daily','qbank','book','grade','audio'));
update storage.buckets
   set file_size_limit = 26214400,
       allowed_mime_types = null
 where id = 'uploads';
alter table public.exam_bank add column if not exists kind text not null default 'exam'
  check (kind in ('exam','lecture','syllabus','notes'));
drop index if exists bank_search_idx;
create index if not exists bank_search_idx on public.exam_bank(status, level, university_id, faculty_id, kind, subject_key);
alter table public.usage_counters drop constraint if exists usage_counters_kind_check;
alter table public.usage_counters add constraint usage_counters_kind_check
  check (kind in ('analysis','tutor','scan','tutor_daily','qbank','book','grade','audio','voice'));


-- ═════ 0010 — manage admins from the admin panel ═════
create or replace function public.list_admins() returns table (email text, full_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.email, p.full_name, p.created_at from public.profiles p
   where p.role = 'admin' and public.is_admin()
   order by p.created_at;
$$;

create or replace function public.set_admin(p_email text, p_admin boolean) returns text
language plpgsql security definer set search_path = public as $$
declare target uuid; admins int;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  select id into target from public.profiles where lower(email) = lower(trim(p_email)) limit 1;
  if target is null then return 'not_found'; end if;
  if not p_admin then
    if target = auth.uid() then return 'self'; end if;
    select count(*) into admins from public.profiles where role = 'admin';
    if admins <= 1 then return 'last_admin'; end if;
  end if;
  update public.profiles set role = case when p_admin then 'admin' else 'student' end where id = target;
  return 'ok';
end $$;

revoke execute on function public.list_admins() from public, anon;
revoke execute on function public.set_admin(text, boolean) from public, anon;
grant execute on function public.list_admins() to authenticated;
grant execute on function public.set_admin(text, boolean) to authenticated;

-- ═════ 0011 — admin control: status, activity, devices ═════
alter table public.profiles add column if not exists status text not null default 'active';
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check check (status in ('active','suspended'));
alter table public.profiles add column if not exists suspended_reason text;
alter table public.profiles add column if not exists last_seen timestamptz;
alter table public.profiles add column if not exists max_devices int not null default 2;

create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    new.role := old.role;
    new.plan := old.plan;
    new.paid_until := old.paid_until;
    new.status := old.status;
    new.suspended_reason := old.suspended_reason;
    new.max_devices := old.max_devices;
  end if;
  new.updated_at := now();
  return new;
end $$;

create table if not exists public.activity (
  id         bigserial primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  action     text not null,
  detail     jsonb not null default '{}'::jsonb,
  ip         text,
  device     text,
  created_at timestamptz not null default now()
);
create index if not exists activity_user_idx on public.activity(user_id, created_at desc);
alter table public.activity enable row level security;
drop policy if exists "admin activity" on public.activity;
create policy "admin activity" on public.activity for select using (public.is_admin());

create table if not exists public.user_devices (
  user_id    uuid not null references auth.users(id) on delete cascade,
  device     text not null,
  ip         text,
  user_agent text,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  primary key (user_id, device)
);
alter table public.user_devices enable row level security;
drop policy if exists "admin devices" on public.user_devices;
create policy "admin devices" on public.user_devices for select using (public.is_admin());

-- 0012 — تقوية الأمان (من مراجعة خبير الأمان):
-- 1) الطالب مايقدرش يغيّر الإيميل أو يصفّر «الـ 24 ساعة التجريبية» بنفسه.
-- 2) تفعيل الـ 24 ساعة بعد رفع إيصال الدفع بقى شغال فعلًا (كان الحارس بيلغيه بالغلط).
-- 3) إضافة أدمن بتدوّر على الإيميل الحقيقي بتاع الحساب، مش الإيميل اللي في البروفايل.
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

-- Re-sync profile emails from the real auth record (undo any self-edited email).
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is distinct from u.email;

-- 0013 — «ارفع المادة كاملة»: الكتاب كله بيتقسم أجزاء وكل جزء بيتحلل لوحده، والتقدم محفوظ هنا
-- (يكمل من مكان ما وقف حتى لو الطالب قفل التطبيق أو غيّر الجهاز).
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


-- 0015 — durable student learning attempts (additive only).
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

-- 0016 — serialize answer writes so concurrent requests cannot lose student answers.
create or replace function public.record_learning_answer(
  p_user uuid,
  p_attempt uuid,
  p_index integer,
  p_choice integer
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_attempt public.learning_attempts%rowtype;
  v_answers jsonb;
  v_result jsonb;
  v_score integer;
  v_total integer;
  v_answered integer;
begin
  select * into v_attempt
  from public.learning_attempts
  where id = p_attempt and user_id = p_user
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  v_total := jsonb_array_length(v_attempt.questions);
  if p_index < 0 or p_index >= v_total or p_choice < 0 or p_choice > 3 then
    return jsonb_build_object('status', 'invalid_index');
  end if;

  if v_attempt.submitted_at is not null then
    return jsonb_build_object(
      'status', 'already_submitted',
      'result', jsonb_build_object('score', coalesce(v_attempt.score, 0), 'total', v_total, 'results', coalesce(v_attempt.results, '[]'::jsonb))
    );
  end if;

  if v_attempt.answers -> p_index <> 'null'::jsonb then
    if v_attempt.answers -> p_index = to_jsonb(p_choice) then
      select count(*) into v_answered
      from jsonb_array_elements(v_attempt.answers) as a(value)
      where a.value <> 'null'::jsonb;
      return jsonb_build_object('status', 'saved', 'answered', v_answered, 'total', v_total);
    end if;
    return jsonb_build_object('status', 'already_answered');
  end if;

  v_answers := jsonb_set(v_attempt.answers, array[p_index::text], to_jsonb(p_choice), false);
  select count(*) into v_answered
  from jsonb_array_elements(v_answers) as a(value)
  where a.value <> 'null'::jsonb;

  if v_answered < v_total then
    update public.learning_attempts set answers = v_answers where id = p_attempt;
    return jsonb_build_object('status', 'saved', 'answered', v_answered, 'total', v_total);
  end if;

  select
    count(*) filter (where (v_answers -> (q.ordinality - 1)::integer) = (q.item -> 'correct_option')),
    jsonb_agg(jsonb_build_object(
      'chosen', (v_answers -> (q.ordinality - 1)::integer),
      'correct_option', q.item -> 'correct_option',
      'correct', (v_answers -> (q.ordinality - 1)::integer) = (q.item -> 'correct_option'),
      'explanation', q.item -> 'explanation'
    ) order by q.ordinality)
  into v_score, v_result
  from jsonb_array_elements(v_attempt.questions) with ordinality as q(item, ordinality);

  update public.learning_attempts
  set answers = v_answers, score = v_score, results = v_result, submitted_at = now()
  where id = p_attempt;

  return jsonb_build_object(
    'status', 'completed', 'answered', v_total, 'total', v_total,
    'result', jsonb_build_object('score', v_score, 'total', v_total, 'results', v_result)
  );
end;
$$;

revoke all on function public.record_learning_answer(uuid, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.record_learning_answer(uuid, uuid, integer, integer) to service_role;

insert into public.app_meta(key, value) values ('schema_version', '16')
on conflict (key) do update set value = excluded.value, updated_at = now();


-- 0017 — source registry with independent provenance, rights, and verification states.
create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  bank_item_id uuid unique references public.exam_bank(id) on delete set null,
  title text not null check (char_length(title) between 2 and 240),
  source_url text,
  publisher text,
  owner_name text,
  source_type text not null default 'other' check (source_type in ('ministry','azhar','university','teacher','student_contributed','publisher','other')),
  system text not null default 'general' check (system in ('thanaweya','azhar','bac','university','general')),
  track text, university_id text, faculty_id text, subject text, subject_key text, lesson text, source_year text,
  rights_status text not null default 'unknown' check (rights_status in ('unknown','link_only','open_license_verified','permission_granted','public_domain_verified','restricted')),
  license_name text, license_url text, permission_evidence text,
  verification_status text not null default 'pending' check (verification_status in ('pending','verified','rejected')),
  official boolean not null default false,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  admin_notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint knowledge_sources_https_url check (source_url is null or source_url ~ '^https://[^[:space:]]+$'),
  constraint knowledge_sources_license_https check (license_url is null or license_url ~ '^https://[^[:space:]]+$'),
  constraint knowledge_sources_official_verified check (official = false or (verification_status = 'verified' and verified_at is not null))
);
create index if not exists knowledge_sources_status_idx on public.knowledge_sources(verification_status, created_at desc);
create index if not exists knowledge_sources_subject_idx on public.knowledge_sources(system, subject_key, track);
create index if not exists knowledge_sources_bank_item_idx on public.knowledge_sources(bank_item_id) where bank_item_id is not null;
alter table public.knowledge_sources enable row level security;
revoke all on table public.knowledge_sources from public, anon, authenticated;
grant select, insert, update, delete on table public.knowledge_sources to service_role;
insert into public.app_meta(key, value) values ('schema_version', '17')
on conflict (key) do update set value = excluded.value, updated_at = now();


-- 0017 — source registry with independent provenance, rights, and verification states.
create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  bank_item_id uuid unique references public.exam_bank(id) on delete set null,
  title text not null check (char_length(title) between 2 and 240),
  source_url text, publisher text, owner_name text,
  source_type text not null default 'other' check (source_type in ('ministry','azhar','university','teacher','student_contributed','publisher','other')),
  system text not null default 'general' check (system in ('thanaweya','azhar','bac','university','general')),
  track text, university_id text, faculty_id text, subject text, subject_key text, lesson text, source_year text,
  rights_status text not null default 'unknown' check (rights_status in ('unknown','link_only','open_license_verified','permission_granted','public_domain_verified','restricted')),
  license_name text, license_url text, permission_evidence text,
  verification_status text not null default 'pending' check (verification_status in ('pending','verified','rejected')),
  official boolean not null default false,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz, admin_notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint knowledge_sources_https_url check (source_url is null or source_url ~ '^https://[^[:space:]]+$'),
  constraint knowledge_sources_license_https check (license_url is null or license_url ~ '^https://[^[:space:]]+$'),
  constraint knowledge_sources_official_verified check (official = false or (verification_status = 'verified' and verified_at is not null))
);
create index if not exists knowledge_sources_status_idx on public.knowledge_sources(verification_status, created_at desc);
create index if not exists knowledge_sources_subject_idx on public.knowledge_sources(system, subject_key, track);
create index if not exists knowledge_sources_bank_item_idx on public.knowledge_sources(bank_item_id) where bank_item_id is not null;
alter table public.knowledge_sources enable row level security;
revoke all on table public.knowledge_sources from public, anon, authenticated;
grant select, insert, update, delete on table public.knowledge_sources to service_role;
insert into public.app_meta(key, value) values ('schema_version', '17') on conflict (key) do update set value = excluded.value, updated_at = now();

-- 0018 — explicit admin-only policy; no browser-role table grants are given.
create policy "admin manage knowledge sources" on public.knowledge_sources for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
insert into public.app_meta(key, value) values ('schema_version', '18') on conflict (key) do update set value = excluded.value, updated_at = now();


-- 0019 — persist stable curriculum, subject, and lesson identities on attempts.
-- Existing rows stay intact; application readers derive fallback keys for legacy attempts.
alter table public.learning_attempts
  add column if not exists curriculum_key text,
  add column if not exists subject_key text,
  add column if not exists lesson_key text;

create index if not exists learning_attempts_identity_idx
  on public.learning_attempts(user_id, curriculum_key, subject_key, lesson_key, created_at desc);

insert into public.app_meta(key, value) values ('schema_version', '19')
on conflict (key) do update set value = excluded.value, updated_at = now();
