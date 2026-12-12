-- 0037 «⭐ عضو مؤسس»: everyone who paid one of the old prices (more than the new 20 EGP term price) gets one
-- extra term (180 days) on top of whatever they have left. No cut-off date: whoever pays the old price before
-- the new one goes live is still included, and nobody who paid 20 is.
-- Safe to run more than once: each student is gifted once, recorded in public.founder_gifts.
-- All in one transaction: if paid_until didn't really move, it raises and NOTHING is kept (run it again).
-- Nothing is deleted; no existing column changes meaning.

begin;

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

-- The profile guard (0028) lets this trusted maintenance script move paid_until (this transaction only).
select set_config('tawaqqa.trusted', '1', true);

-- Who is about to be gifted (not gifted before), to check the result below.
create temp table _gift_now on commit drop as
  select distinct p.user_id as id
    from public.payments p
   where p.status = 'approved' and p.amount_egp > 20
     and p.user_id not in (select user_id from public.founder_gifts);

with payers as (
  select p.user_id, sum(p.amount_egp)::int as paid
    from public.payments p
   where p.status = 'approved' and p.amount_egp > 20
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

-- Proof: every student gifted just now has paid_until at least 179 days from now. Otherwise roll back.
do $$
declare bad int;
begin
  select count(*) into bad
    from _gift_now g join public.profiles pr on pr.id = g.id
   where pr.paid_until is null or pr.paid_until < now() + interval '179 days';
  if bad > 0 then
    raise exception 'founders gift: % students did not get the 180 days (profile guard?). Nothing was saved.', bad;
  end if;
end $$;

commit;

-- How many were gifted (shown after running):
select count(*) as founders_gifted from public.founder_gifts;
