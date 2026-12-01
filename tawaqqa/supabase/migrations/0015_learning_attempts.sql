-- 0015 — durable student learning attempts (additive only).
create table if not exists public.learning_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  system text not null check (system in ('thanaweya','azhar','bac','university')),
  track text not null default '',
  subject text not null,
  lesson text not null default '',
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array'),
  score int check (score is null or score >= 0),
  results jsonb check (results is null or jsonb_typeof(results) = 'array'),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  check (score is null or score <= jsonb_array_length(questions)),
  check (jsonb_array_length(answers) = jsonb_array_length(questions))
);
create index if not exists learning_attempts_user_idx on public.learning_attempts(user_id, created_at desc);
alter table public.learning_attempts enable row level security;
drop policy if exists "own learning attempts" on public.learning_attempts;
create policy "own learning attempts" on public.learning_attempts for select using (user_id = auth.uid() or public.is_admin());
insert into public.app_meta(key, value) values ('schema_version', '15')
on conflict (key) do update set value = excluded.value, updated_at = now();
