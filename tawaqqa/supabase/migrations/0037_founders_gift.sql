-- 0037 «⭐ عضو مؤسس»: everyone who paid one of the old prices (more than the new 20 EGP term price) gets one
-- extra term (180 days) on top of whatever they have left. Nobody who paid 20 is included.
-- Safe to run more than once: each student is gifted once, recorded in public.founder_gifts.
-- v2: one DO block (the Supabase SQL editor does not keep a temp table between statements). The block is
-- one transaction: if any founder's paid_until did not really move, it raises and NOTHING is kept.
-- It also repairs a gift the first version recorded while paid_until stayed where it was.
-- Nothing is deleted; no existing column changes meaning.

create table if not exists public.founder_gifts (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  days       int  not null default 180,
  paid_egp   int  not null default 0,
  gifted_at  timestamptz not null default now()
);
alter table public.founder_gifts enable row level security;
drop policy if exists founder_gifts_self on public.founder_gifts;
create policy founder_gifts_self on public.founder_gifts for select using (auth.uid() = user_id);

do $$
declare
  added int;
  moved int;
  bad int;
begin
  -- The profile guard (0028) lets this trusted maintenance script move paid_until (this transaction only).
  perform set_config('tawaqqa.trusted', '1', true);

  insert into public.founder_gifts (user_id, days, paid_egp, gifted_at)
  select p.user_id, 180, sum(p.amount_egp)::int, now()
    from public.payments p
   where p.status = 'approved' and p.amount_egp > 20
   group by p.user_id
  on conflict (user_id) do nothing;
  get diagnostics added = row_count;

  -- Every gift whose days haven't reached paid_until yet (new ones, or a v1 run the guard undid).
  update public.profiles pr
     set paid_until = greatest(coalesce(pr.paid_until, now()), now()) + make_interval(days => g.days)
    from public.founder_gifts g
   where pr.id = g.user_id
     and (pr.paid_until is null or pr.paid_until < g.gifted_at + make_interval(days => g.days - 1));
  get diagnostics moved = row_count;

  select count(*) into bad
    from public.founder_gifts g join public.profiles pr on pr.id = g.user_id
   where pr.paid_until is null or pr.paid_until < g.gifted_at + make_interval(days => g.days - 1);
  if bad > 0 then
    raise exception 'founders gift: % students did not get the 180 days (profile guard?). Nothing was saved.', bad;
  end if;

  perform set_config('tawaqqa.trusted', '', true);
  raise notice 'founders gift: % new, % updated', added, moved;
end $$;

select count(*) as founders_gifted from public.founder_gifts;
