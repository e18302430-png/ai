-- 0006 — «مكتبة المادة»: the exam bank becomes a full course library per
-- university / faculty / subject: past exams + lecture files + official syllabus + summaries.
alter table public.exam_bank add column if not exists kind text not null default 'exam'
  check (kind in ('exam','lecture','syllabus','notes'));
drop index if exists bank_search_idx;
create index if not exists bank_search_idx on public.exam_bank(status, level, university_id, faculty_id, kind, subject_key);
