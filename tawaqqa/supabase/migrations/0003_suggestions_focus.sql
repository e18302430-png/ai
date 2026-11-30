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
