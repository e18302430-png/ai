-- 0008 — لوحة الإدارة بتحقق بخطوتين: أي صلاحية أدمن في قاعدة البيانات (الموافقة على الدفع،
-- قراءة بيانات الطلاب، مراجعة البنك…) بقت محتاجة إن الأدمن يكون داخل بكود Google Authenticator
-- (aal2) — مش كفاية إن الإيميل يتسرق.
-- لو ضاع موبايل الأدمن: من Supabase → Authentication → Users → المستخدم → امسح الـ MFA factor، وسجّل تاني.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
     and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;
