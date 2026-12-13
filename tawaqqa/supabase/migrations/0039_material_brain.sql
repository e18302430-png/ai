-- 0039 «🧠 مخ المادة»: the text of every file a student analyses, kept in small passages and searchable,
-- so the tutor answers from the student's OWN files (and still answers when every AI is busy) without
-- reading the whole file again. Text only (no file is kept). Deleted with its analysis (on delete cascade)
-- and after 180 days. Only the server writes; a student can read only their own passages.
-- Safe to run more than once. Nothing existing is changed.

create table if not exists public.material_chunks (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  analysis_id uuid not null references public.analyses(id) on delete cascade,
  file        text not null default '',
  idx         int  not null default 0,
  body        text not null,
  norm        text not null,                         -- normalised Arabic (no diacritics, one alef, ة→ه, ى→ي)
  tsv         tsvector generated always as (to_tsvector('simple', norm)) stored,
  created_at  timestamptz not null default now()
);
create index if not exists material_chunks_tsv on public.material_chunks using gin (tsv);
create index if not exists material_chunks_owner on public.material_chunks (user_id, analysis_id);

alter table public.material_chunks enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'material_chunks' and policyname = 'own material chunks') then
    create policy "own material chunks" on public.material_chunks for select using (user_id = auth.uid() or public.is_admin());
  end if;
end $$;

-- The best passages of one analysis for a question (words already normalised by the server, OR-ed).
create or replace function public.match_material(p_user uuid, p_analysis uuid, p_words text[], p_k int default 4)
returns table (file text, idx int, body text, rank real)
language sql stable security definer set search_path = public as $$
  with q as (
    select to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' | ')) as q
      from unnest(p_words) w where length(w) > 1
  )
  select c.file, c.idx, c.body, ts_rank(c.tsv, q.q) as rank
    from public.material_chunks c, q
   where c.user_id = p_user and c.analysis_id = p_analysis and q.q is not null and c.tsv @@ q.q
   order by rank desc
   limit greatest(1, least(p_k, 8));
$$;
revoke all on function public.match_material(uuid, uuid, text[], int) from public, anon, authenticated;
grant execute on function public.match_material(uuid, uuid, text[], int) to service_role;

delete from public.material_chunks where created_at < now() - interval '180 days';

-- ✅ Check: should return «material brain | ok»
select 'material brain' as "الحاجة", case when to_regclass('public.material_chunks') is not null then 'ok' else 'missing' end as "الحالة";
