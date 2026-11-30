-- 0011 — «مركز التحكم»: حالة الحساب (نشط/معلّق)، سجل نشاط الطالب، وأجهزته (منع مشاركة الحساب).
alter table public.profiles add column if not exists status text not null default 'active';
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check check (status in ('active','suspended'));
alter table public.profiles add column if not exists suspended_reason text;
alter table public.profiles add column if not exists last_seen timestamptz;
alter table public.profiles add column if not exists max_devices int not null default 2;

-- The student can never un-suspend themselves or raise their own device limit.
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
