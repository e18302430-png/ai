-- 0037 «⭐ عضو مؤسس»: everyone who paid before the 20 EGP term price (13 Dec 2026) gets one extra term (180 days)
-- on top of whatever they have left. Additive and safe to run more than once: each student is gifted once,
-- recorded in public.founder_gifts. Nothing is deleted; no existing column changes meaning.

create table if not exists public.founder_gifts (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  days       int  not null default 180,
  paid_egp   int  not null default 0,
  gifted_at  timestamptz not null default now()
);
alter table public.founder_gifts enable row level security;
-- A student may see their own badge; only the service role writes.
drop policy if exists founder_gifts_self on public.founder_gifts;
create policy founder_gifts_self on public.founder_gifts for select using (auth.uid() = user_id);

-- The profile guard (0028) lets this trusted maintenance script move paid_until.
select set_config('tawaqqa.trusted', '1', false);

with payers as (
  select p.user_id, sum(p.amount_egp)::int as paid
    from public.payments p
   where p.status = 'approved'
     and p.created_at < timestamptz '2026-12-13 00:00:00+02'
   group by p.user_id
), fresh as (
  insert into public.founder_gifts (user_id, days, paid_egp)
  select user_id, 180, paid from payers
  on conflict (user_id) do nothing
  returning user_id, days
)
update public.profiles pr
   set paid_until = greatest(coalesce(pr.paid_until, now()), now()) + make_interval(days => f.days)
  from fresh f
 where pr.id = f.user_id;

select set_config('tawaqqa.trusted', '', false);

-- How many were gifted (shown after running):
select count(*) as founders_gifted from public.founder_gifts;
