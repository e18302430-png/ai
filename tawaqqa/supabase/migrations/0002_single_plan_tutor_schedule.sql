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
