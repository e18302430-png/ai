-- 0025 — أمان الرصيد + إعدادات من لوحة الإدارة + الأتمتة + الإشعارات.
-- طريقة التشغيل: Supabase ← SQL Editor ← New query ← الصق الملف كله ← Run.
-- آمن تشغّله أكتر من مرة، ومفيهوش أي حذف لبيانات. في الآخر هيطلعلك جدول فيه ✅ لكل حاجة.

-- 0) أساسيات من ملفات قديمة (لو ناقصة عندك بتتعمل، ولو موجودة مفيش حاجة بتتغير).
create extension if not exists pgcrypto;
create table if not exists public.app_meta (key text primary key, value text not null, updated_at timestamptz not null default now());
alter table public.app_meta enable row level security;
alter table public.profiles add column if not exists provisional_used boolean not null default false;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'term_end' and pronamespace = 'public'::regnamespace) then
    execute $f$
      create function public.term_end(ts timestamptz default now()) returns timestamptz
      language plpgsql stable as $b$
      declare d date := (ts at time zone 'Africa/Cairo')::date; y int := extract(year from d); e date;
      begin
        if extract(month from d) between 2 and 7 then e := make_date(y, 7, 31);
        elsif extract(month from d) = 1 then e := make_date(y, 1, 31);
        else e := make_date(y + 1, 1, 31); end if;
        if e - d < 14 then
          e := case when extract(month from e) = 1 then make_date(extract(year from e)::int, 7, 31) else make_date(extract(year from e)::int + 1, 1, 31) end;
        end if;
        return (e::timestamp + time '23:59:59') at time zone 'Africa/Cairo';
      end $b$;
    $f$;
  end if;
end $$;

-- 1) Every paid analysis is a job: written BEFORE charging, so a killed function is refunded by the cron.
create table if not exists public.analysis_jobs (
  id         text primary key,                 -- = the client request_id = analyses.id when done
  user_id    uuid not null references auth.users(id) on delete cascade,
  status     text not null default 'running' check (status in ('running','done','failed','refunded')),
  error      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists analysis_jobs_status_idx on public.analysis_jobs(status, created_at);
create index if not exists analysis_jobs_user_idx on public.analysis_jobs(user_id, created_at desc);
alter table public.analysis_jobs enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'analysis_jobs' and policyname = 'own jobs') then
    create policy "own jobs" on public.analysis_jobs for select using (user_id = auth.uid() or public.is_admin());
  end if;
end $$;

-- 2) Rate limits that survive serverless cold starts (link-code guessing, etc.). Service role only.
create table if not exists public.rate_hits (
  key    text not null,
  bucket timestamptz not null,
  count  int not null default 0,
  primary key (key, bucket)
);
alter table public.rate_hits enable row level security;
create or replace function public.rate_hit(p_key text, p_window_s int, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare b timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_s) * p_window_s); c int;
begin
  insert into public.rate_hits(key, bucket, count) values (p_key, b, 1)
  on conflict (key, bucket) do update set count = public.rate_hits.count + 1
  returning count into c;
  return c <= p_max;
end $$;
revoke execute on function public.rate_hit(text, int, int) from public, anon, authenticated;

-- 3) Settings the admin edits from the panel (payment numbers, automation switches).
--    Keys starting with 'public.' are readable by everyone (the checkout needs the Vodafone Cash number).
create table if not exists public.app_settings (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.app_settings enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_settings' and policyname = 'read public settings') then
    create policy "read public settings" on public.app_settings for select using (key like 'public.%' or public.is_admin());
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_settings' and policyname = 'admin writes settings') then
    create policy "admin writes settings" on public.app_settings for all using (public.is_admin()) with check (public.is_admin());
  end if;
end $$;
insert into public.app_settings(key, value) values
  ('public.payments', '{"vodafone_cash": "", "instapay": ""}'::jsonb),
  ('automation', '{"admin_payment_alerts": true, "daily_admin_report": true, "expiry_reminders": true, "auto_refund_stuck": true}'::jsonb)
on conflict (key) do nothing;

-- 4) 24-hour provisional access only for a real uploaded receipt (no free day from an empty form).
create or replace function public.grant_provisional_access() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.receipt_path is null or length(new.receipt_path) < 5 then return new; end if;
  perform set_config('tawaqqa.trusted', '1', true);
  update public.profiles
     set paid_until = now() + interval '24 hours', provisional_used = true
   where id = new.user_id and not provisional_used and (paid_until is null or paid_until < now());
  perform set_config('tawaqqa.trusted', '', true);
  return new;
end $$;

-- 5) One-tap payment review from the admin's Telegram (the server calls this with the service role,
--    after checking the tapping chat belongs to an admin). Same effect as the panel's RPCs.
create or replace function public.review_payment_as(p_id uuid, p_admin uuid, p_approve boolean, p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then raise exception 'not admin'; end if;
  perform set_config('tawaqqa.trusted', '1', true);
  if p_approve then
    update public.payments set status = 'approved', admin_note = p_note, reviewed_by = p_admin, reviewed_at = now()
     where id = p_id and status = 'pending' returning user_id into uid;
    if uid is not null then
      update public.profiles set plan = 'all', paid_until = greatest(coalesce(paid_until, now()), public.term_end()) where id = uid;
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

insert into public.app_meta(key, value) values ('schema_version', '25') on conflict (key) do update set value = excluded.value, updated_at = now();

-- ✔ تأكيد: لازم كل السطور تبقى ✅
select 'جدول التحليلات (analysis_jobs)' as "الحاجة", case when to_regclass('public.analysis_jobs') is not null then '✅' else '❌' end as "الحالة"
union all select 'حدود المحاولات (rate_hits)', case when to_regclass('public.rate_hits') is not null then '✅' else '❌' end
union all select 'إعدادات اللوحة (app_settings)', case when to_regclass('public.app_settings') is not null then '✅' else '❌' end
union all select 'رقم فودافون كاش والأوتوماتيك', case when (select count(*) from public.app_settings where key in ('public.payments','automation')) = 2 then '✅' else '❌' end
union all select 'التفعيل من تيليجرام (review_payment_as)', case when exists (select 1 from pg_proc where proname = 'review_payment_as') then '✅' else '❌' end
union all select 'حسابات الأدمن', coalesce((select count(*)::text from public.profiles where role = 'admin'), '0') || ' أدمن'
union all select 'نسخة قاعدة البيانات', (select value from public.app_meta where key = 'schema_version');
