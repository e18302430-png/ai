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
