-- 0019 — persist stable curriculum, subject, and lesson identities on attempts.
-- Existing rows stay intact; application readers derive fallback keys for legacy attempts.
alter table public.learning_attempts
  add column if not exists curriculum_key text,
  add column if not exists subject_key text,
  add column if not exists lesson_key text;

create index if not exists learning_attempts_identity_idx
  on public.learning_attempts(user_id, curriculum_key, subject_key, lesson_key, created_at desc);

insert into public.app_meta(key, value) values ('schema_version', '19')
on conflict (key) do update set value = excluded.value, updated_at = now();
