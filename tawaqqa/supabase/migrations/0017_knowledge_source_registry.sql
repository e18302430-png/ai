-- 0017 — source registry with independent provenance, rights, and verification states.
-- Student-facing access remains server-mediated; service_role is the only Data API role granted.
create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  bank_item_id uuid unique references public.exam_bank(id) on delete set null,
  title text not null check (char_length(title) between 2 and 240),
  source_url text,
  publisher text,
  owner_name text,
  source_type text not null default 'other'
    check (source_type in ('ministry','azhar','university','teacher','student_contributed','publisher','other')),
  system text not null default 'general'
    check (system in ('thanaweya','azhar','bac','university','general')),
  track text,
  university_id text,
  faculty_id text,
  subject text,
  subject_key text,
  lesson text,
  source_year text,
  rights_status text not null default 'unknown'
    check (rights_status in ('unknown','link_only','open_license_verified','permission_granted','public_domain_verified','restricted')),
  license_name text,
  license_url text,
  permission_evidence text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected')),
  official boolean not null default false,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  admin_notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint knowledge_sources_https_url check (
    source_url is null or source_url ~ '^https://[^[:space:]]+$'
  ),
  constraint knowledge_sources_license_https check (
    license_url is null or license_url ~ '^https://[^[:space:]]+$'
  ),
  constraint knowledge_sources_official_verified check (
    official = false or (verification_status = 'verified' and verified_at is not null)
  )
);

create index if not exists knowledge_sources_status_idx
  on public.knowledge_sources(verification_status, created_at desc);
create index if not exists knowledge_sources_subject_idx
  on public.knowledge_sources(system, subject_key, track);
create index if not exists knowledge_sources_bank_item_idx
  on public.knowledge_sources(bank_item_id) where bank_item_id is not null;

alter table public.knowledge_sources enable row level security;
revoke all on table public.knowledge_sources from public, anon, authenticated;
grant select, insert, update, delete on table public.knowledge_sources to service_role;

insert into public.app_meta(key, value)
values ('schema_version', '17')
on conflict (key) do update set value = excluded.value, updated_at = now();
