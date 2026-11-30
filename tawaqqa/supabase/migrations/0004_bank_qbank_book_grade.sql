-- Tawaqqa 0004: shared exam bank (per university / faculty / subject / professor, incl. official
-- ministry papers), question banks, textbook summaries and handwritten-answer grading counters.

alter table public.usage_counters drop constraint if exists usage_counters_kind_check;
alter table public.usage_counters add constraint usage_counters_kind_check
  check (kind in ('analysis','tutor','scan','tutor_daily','qbank','book','grade'));

create table if not exists public.exam_bank (
  id            uuid primary key default gen_random_uuid(),
  uploader_id   uuid references auth.users(id) on delete set null,
  level         text not null check (level in ('thanaweya','university')),
  university_id text,                    -- catalog id (null for thanaweya)
  faculty_id    text,                    -- catalog id (null for thanaweya)
  track         text,                    -- thanaweya grade/track label
  subject       text not null check (char_length(subject) between 1 and 160),
  subject_key   text not null,           -- normalised for search
  professor     text,
  year          text not null check (char_length(year) between 2 and 20),
  term          text,                    -- midterm / final / first term …
  storage_path  text not null,
  mimetype      text not null,
  bytes         int  not null default 0,
  official      boolean not null default false,  -- ministry / official papers (admin-flagged)
  status        text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note    text,
  uses          int not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists bank_search_idx on public.exam_bank(status, level, university_id, faculty_id, subject_key);
alter table public.exam_bank enable row level security;
-- Listing / downloading goes through the API (service role); admins moderate directly.
create policy "admin bank" on public.exam_bank for all using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public) values ('bank','bank', false) on conflict do nothing;
create policy "bank upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'bank' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "bank admin read" on storage.objects for select to authenticated
  using (bucket_id = 'bank' and public.is_admin());

-- Saved question-bank sets, book guides and grading history per analysis.
alter table public.analyses add column if not exists extras jsonb not null default '{}'::jsonb;
