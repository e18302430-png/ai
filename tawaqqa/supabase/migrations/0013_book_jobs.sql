-- 0013 — «ارفع المادة كاملة»: الكتاب كله بيتقسم أجزاء وكل جزء بيتحلل لوحده، والتقدم محفوظ هنا
-- (يكمل من مكان ما وقف حتى لو الطالب قفل التطبيق أو غيّر الجهاز).
update storage.buckets set file_size_limit = 52428800 where id = 'uploads';  -- 50 ميجا (أقصى حد في Supabase المجاني)

create table if not exists public.book_jobs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  path        text not null,                 -- الملف الأصلي في uploads (بيتمسح أول ما الشغل يخلص)
  name        text not null default '',
  pages       int  not null,
  parts       jsonb not null default '[]',   -- [{from,to,status:'todo'|'done'|'failed',result}]
  lang        text not null default 'ar',
  topic_names jsonb not null default '[]',
  analysis_id text,
  status      text not null default 'running' check (status in ('running','done','failed','cancelled')),
  result      jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists book_jobs_user_idx on public.book_jobs(user_id, created_at desc);
alter table public.book_jobs enable row level security;
drop policy if exists "own book jobs" on public.book_jobs;
create policy "own book jobs" on public.book_jobs for select using (user_id = auth.uid() or public.is_admin());
