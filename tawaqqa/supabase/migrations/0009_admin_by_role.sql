-- 0009 — لوحة الإدارة بالإيميل العادي: الأدمن = الحساب اللي role بتاعه admin (من غير تحقق بخطوتين).
-- بيلغي شرط الـ aal2 اللي في 0008. قاعدة البيانات لسه بترفض أي حد مش أدمن.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
