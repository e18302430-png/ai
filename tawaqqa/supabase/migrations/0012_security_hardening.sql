-- 0012 — تقوية الأمان (من مراجعة خبير الأمان):
-- 1) الطالب مايقدرش يغيّر الإيميل أو يصفّر «الـ 24 ساعة التجريبية» بنفسه.
-- 2) تفعيل الـ 24 ساعة بعد رفع إيصال الدفع بقى شغال فعلًا (كان الحارس بيلغيه بالغلط).
-- 3) إضافة أدمن بتدوّر على الإيميل الحقيقي بتاع الحساب، مش الإيميل اللي في البروفايل.
create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_admin()
     and coalesce(current_setting('tawaqqa.trusted', true), '') <> '1' then
    new.role := old.role;
    new.plan := old.plan;
    new.paid_until := old.paid_until;
    new.status := old.status;
    new.suspended_reason := old.suspended_reason;
    new.max_devices := old.max_devices;
    new.email := old.email;
    new.provisional_used := old.provisional_used;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.grant_provisional_access() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('tawaqqa.trusted', '1', true);
  update public.profiles
     set paid_until = now() + interval '24 hours', provisional_used = true
   where id = new.user_id and not provisional_used and (paid_until is null or paid_until < now());
  perform set_config('tawaqqa.trusted', '', true);
  return new;
end $$;

create or replace function public.set_admin(p_email text, p_admin boolean) returns text
language plpgsql security definer set search_path = public, auth as $$
declare target uuid; admins int;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  select u.id into target from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1;
  if target is null then return 'not_found'; end if;
  if not exists (select 1 from public.profiles where id = target) then return 'not_found'; end if;
  if not p_admin then
    if target = auth.uid() then return 'self'; end if;
    select count(*) into admins from public.profiles where role = 'admin';
    if admins <= 1 then return 'last_admin'; end if;
  end if;
  update public.profiles set role = case when p_admin then 'admin' else 'student' end where id = target;
  return 'ok';
end $$;
revoke execute on function public.set_admin(text, boolean) from public, anon;
grant execute on function public.set_admin(text, boolean) to authenticated;

-- Re-sync profile emails from the real auth record (undo any self-edited email).
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is distinct from u.email;
