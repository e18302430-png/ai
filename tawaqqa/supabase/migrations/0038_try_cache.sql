-- «جرّب درس» answers shared by every server instance: the same (stage, subject, lesson) is paid for once.
-- Additive and safe to run any time; the server works without it (falls back to its in-memory cache).
create table if not exists public.try_cache (
  key        text primary key,
  text       text not null,
  created_at timestamptz not null default now()
);
alter table public.try_cache enable row level security;
-- No policies: only the service role (the server) reads or writes it.
