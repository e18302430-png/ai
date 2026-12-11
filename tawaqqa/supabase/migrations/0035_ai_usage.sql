-- «⚡ سعة الذكاء الاصطناعي»: how many AI requests each provider answered (or failed) per day, so the admin
-- sees how much of the free daily capacity is used and when it will run out. Written by the server only.
-- Safe to run more than once. Nothing is dropped.

create table if not exists public.ai_usage (
  day      date not null,
  provider text not null,
  ok       int  not null default 0,
  fail     int  not null default 0,
  primary key (day, provider)
);
alter table public.ai_usage enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ai_usage' and policyname = 'admin ai usage') then
    create policy "admin ai usage" on public.ai_usage for select using (public.is_admin());
  end if;
end $$;

-- One call = one row bump, counted on the Cairo day.
create or replace function public.ai_usage_bump(p_provider text, p_ok boolean)
returns void language sql security definer set search_path = public as $$
  insert into public.ai_usage(day, provider, ok, fail)
  values ((now() at time zone 'Africa/Cairo')::date, left(p_provider, 40), case when p_ok then 1 else 0 end, case when p_ok then 0 else 1 end)
  on conflict (day, provider) do update
    set ok = ai_usage.ok + excluded.ok, fail = ai_usage.fail + excluded.fail;
$$;
revoke all on function public.ai_usage_bump(text, boolean) from public, anon, authenticated;
grant execute on function public.ai_usage_bump(text, boolean) to service_role;

delete from public.ai_usage where day < current_date - 90;

-- ✅ Check: should return one row «ai_usage | ok»
select 'ai_usage' as "table", case when to_regclass('public.ai_usage') is not null then 'ok' else 'missing' end as status;
