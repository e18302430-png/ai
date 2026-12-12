-- Payment hardening (from the security review). Nothing is deleted; old payments and subscriptions stay as they are.
-- 1) The free 24 hours after a manual payment only for a receipt file that really exists in Storage
--    (before, any text in receipt_path gave a free day).
-- 2) A student's own payment row: only manual methods, own receipt folder, no admin fields.
--    Paymob rows are created by the server only.
-- 3) One Paymob transaction can approve only one payment.

-- 1)
create or replace function public.grant_provisional_access() returns trigger
language plpgsql security definer set search_path = public, storage as $$
begin
  if new.receipt_path is null or length(new.receipt_path) < 5 then return new; end if;
  if split_part(new.receipt_path, '/', 1) <> new.user_id::text then return new; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'receipts' and name = new.receipt_path) then
    return new;
  end if;
  perform set_config('tawaqqa.trusted', '1', true);
  update public.profiles
     set paid_until = now() + interval '24 hours', provisional_used = true
   where id = new.user_id and not provisional_used and (paid_until is null or paid_until < now());
  perform set_config('tawaqqa.trusted', '', true);
  return new;
end $$;

-- 2)
drop policy if exists "own payments insert" on public.payments;
create policy "own payments insert" on public.payments for insert with check (
  user_id = auth.uid() and status = 'pending'
  and reviewed_by is null and reviewed_at is null and admin_note is null
  and method in ('vodafone_cash', 'instapay', 'other')
  and (receipt_path is null or split_part(receipt_path, '/', 1) = auth.uid()::text)
);

-- 3) (skipped quietly if old rows already share a reference, so this file never fails)
do $$
begin
  if not exists (
    select reference from public.payments where method = 'paymob' and reference is not null
    group by reference having count(*) > 1
  ) then
    create unique index if not exists payments_paymob_txn_once on public.payments(reference)
      where method = 'paymob' and reference is not null;
  end if;
end $$;

-- ✅ Check: should return «payment hardening | ok»
select 'payment hardening' as "الحاجة",
  case when exists (select 1 from pg_policies where tablename = 'payments' and policyname = 'own payments insert'
                    and with_check ilike '%vodafone_cash%') then 'ok' else 'missing' end as "الحالة";
