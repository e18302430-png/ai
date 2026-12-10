-- «⏳ طابور التحليل»: an analysis that failed only because every AI was busy is retried automatically
-- (minutes to hours later). The uploaded files are kept until it finishes, then deleted as usual.
-- The student hears the result on email + Telegram + «📬 صندوق توقّع».

create table if not exists public.analysis_queue (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  job_id      text not null unique,                 -- = analysis_jobs.id = analyses.id when done
  refs        jsonb not null,                       -- the uploaded files (storage paths)
  meta        jsonb not null,                       -- the analysis request as the app sent it
  status      text not null default 'pending' check (status in ('pending','running','done','failed')),
  attempts    int not null default 0,
  last_error  text,
  next_at     timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists analysis_queue_due on public.analysis_queue(status, next_at);
create index if not exists analysis_queue_user on public.analysis_queue(user_id, created_at desc);

alter table public.analysis_queue enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'analysis_queue' and policyname = 'own analysis queue') then
    create policy "own analysis queue" on public.analysis_queue for select using (user_id = auth.uid() or public.is_admin());
  end if;
end $$;

delete from public.analysis_queue where created_at < now() - interval '30 days';

insert into public.app_meta(key, value) values ('schema_version', '34') on conflict (key) do update set value = excluded.value, updated_at = now();

-- Check: should return analysis_queue.
select table_name from information_schema.tables where table_schema = 'public' and table_name = 'analysis_queue';
