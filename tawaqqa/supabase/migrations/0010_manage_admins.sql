-- 0010 — «المشرفين»: الأدمن يضيف أو يشيل أدمن تاني بالإيميل من لوحة الإدارة.
-- اللي هيبقى أدمن لازم يكون سجّل دخول في المنصة مرة واحدة على الأقل (عشان حسابه يبقى موجود).
create or replace function public.list_admins() returns table (email text, full_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.email, p.full_name, p.created_at from public.profiles p
   where p.role = 'admin' and public.is_admin()
   order by p.created_at;
$$;

create or replace function public.set_admin(p_email text, p_admin boolean) returns text
language plpgsql security definer set search_path = public as $$
declare target uuid; admins int;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  select id into target from public.profiles where lower(email) = lower(trim(p_email)) limit 1;
  if target is null then return 'not_found'; end if;
  if not p_admin then
    if target = auth.uid() then return 'self'; end if;
    select count(*) into admins from public.profiles where role = 'admin';
    if admins <= 1 then return 'last_admin'; end if;
  end if;
  update public.profiles set role = case when p_admin then 'admin' else 'student' end where id = target;
  return 'ok';
end $$;

revoke execute on function public.list_admins() from public, anon;
revoke execute on function public.set_admin(text, boolean) from public, anon;
grant execute on function public.list_admins() to authenticated;
grant execute on function public.set_admin(text, boolean) to authenticated;
