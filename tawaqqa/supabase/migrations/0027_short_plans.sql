-- Short plans next to the term plan: «ليلة الامتحان» (3 days) and «أسبوع» (7 days).
-- They reuse plan codes the payments table already accepts: exam_pass = 3 days, monthly = 7 days.
-- Approving a payment now gives the time its plan bought (the term plan is unchanged).
-- Safe to run more than once. Nothing is dropped.

create or replace function public.plan_until(p_code text, p_current timestamptz) returns timestamptz
language sql stable set search_path = public as $$
  select case p_code
    when 'exam_pass' then greatest(coalesce(p_current, now()), now()) + interval '3 days'
    when 'monthly'   then greatest(coalesce(p_current, now()), now()) + interval '7 days'
    else greatest(coalesce(p_current, now()), public.term_end())
  end
$$;

create or replace function public.approve_term_payment(p_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid; code text;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  update public.payments set status = 'approved', admin_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_id and status = 'pending' returning user_id, plan_code into uid, code;
  if uid is null then raise exception 'payment not pending'; end if;
  perform set_config('tawaqqa.trusted', '1', true);
  -- First purchase: start from now (the 24-hour provisional day isn't time already bought).
  update public.profiles set plan = 'all',
         paid_until = public.plan_until(code, case when exists (select 1 from public.payments where user_id = uid and status = 'approved' and id <> p_id) then paid_until else now() end)
   where id = uid;
  perform set_config('tawaqqa.trusted', '', true);
end $$;

create or replace function public.review_payment_as(p_id uuid, p_admin uuid, p_approve boolean, p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid; code text;
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then raise exception 'not admin'; end if;
  perform set_config('tawaqqa.trusted', '1', true);
  if p_approve then
    update public.payments set status = 'approved', admin_note = p_note, reviewed_by = p_admin, reviewed_at = now()
     where id = p_id and status = 'pending' returning user_id, plan_code into uid, code;
    if uid is not null then
      update public.profiles set plan = 'all',
             paid_until = public.plan_until(code, case when exists (select 1 from public.payments where user_id = uid and status = 'approved' and id <> p_id) then paid_until else now() end)
       where id = uid;
    end if;
  else
    update public.payments set status = 'rejected', admin_note = coalesce(p_note, 'مرفوض'), reviewed_by = p_admin, reviewed_at = now()
     where id = p_id and status = 'pending' returning user_id into uid;
    if uid is not null then
      update public.profiles set paid_until = now()
       where id = uid and paid_until <= now() + interval '24 hours'
         and not exists (select 1 from public.payments where user_id = uid and status = 'approved');
    end if;
  end if;
  perform set_config('tawaqqa.trusted', '', true);
  return uid;
end $$;
revoke execute on function public.review_payment_as(uuid, uuid, boolean, text) from public, anon, authenticated;

insert into public.app_meta(key, value) values ('schema_version', '27') on conflict (key) do update set value = excluded.value, updated_at = now();

-- ✅ Check: should return «short plans | ok»
select 'short plans' as "الحاجة", case when to_regprocedure('public.plan_until(text, timestamptz)') is not null then 'ok' else 'missing' end as "الحالة";
