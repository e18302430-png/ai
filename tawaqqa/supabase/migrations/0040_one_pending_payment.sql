-- One manual payment request under review per student at a time (double-tap / second receipt guard).
-- Nothing is deleted or changed: old rows stay as they are. The index is only created when no student
-- already has two pending manual requests (otherwise it would fail); the app also checks before sending.
do $$
begin
  if not exists (
    select 1 from public.payments
     where status = 'pending' and method <> 'paymob'
     group by user_id having count(*) > 1
  ) then
    create unique index if not exists payments_one_pending_manual
      on public.payments (user_id) where status = 'pending' and method <> 'paymob';
  else
    raise notice 'payments_one_pending_manual skipped: some students already have 2+ pending requests (review them, then run this again)';
  end if;
end $$;
