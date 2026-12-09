-- Instant payment (Paymob: card + mobile wallets). The server creates a pending payment with
-- method 'paymob', and when Paymob's signed callback says it was paid, it activates the plan here.
-- Needs 0027 (plan_until). Safe to run more than once. Nothing is dropped.

create or replace function public.paymob_approve(p_id uuid, p_txn text, p_amount_cents int) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid; code text;
begin
  perform set_config('tawaqqa.trusted', '1', true);
  -- Only a pending Paymob payment, for exactly the amount we asked for, moves to approved (once).
  update public.payments set status = 'approved', reference = p_txn, reviewed_at = now(), admin_note = 'دفع فوري (Paymob)'
   where id = p_id and status = 'pending' and method = 'paymob' and amount_egp * 100 = p_amount_cents
   returning user_id, plan_code into uid, code;
  if uid is not null then
    update public.profiles set plan = 'all',
           paid_until = public.plan_until(code, case when exists (select 1 from public.payments where user_id = uid and status = 'approved' and id <> p_id) then paid_until else now() end)
     where id = uid;
  end if;
  perform set_config('tawaqqa.trusted', '', true);
  return uid;
end $$;
revoke execute on function public.paymob_approve(uuid, text, int) from public, anon, authenticated;

insert into public.app_meta(key, value) values ('schema_version', '29') on conflict (key) do update set value = excluded.value, updated_at = now();

-- ✅ Check: should return «paymob | ok»
select 'paymob' as "الحاجة", case when to_regprocedure('public.paymob_approve(uuid, text, integer)') is not null then 'ok' else 'missing' end as "الحالة";
