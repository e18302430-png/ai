-- Shared lists contain only the reference labels the owner explicitly previews.
create table if not exists public.reading_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_key text not null check(length(book_key) between 1 and 100),
  title text not null check(length(title) between 1 and 300),
  page_refs text[] not null check(cardinality(page_refs) between 1 and 100 and length(array_to_string(page_refs, ' ')) <= 16000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  constraint reading_list_expiry check(expires_at > created_at and expires_at <= created_at + interval '7 days')
);
create index if not exists reading_lists_owner_book on public.reading_lists(owner_id,book_key);
alter table public.reading_lists enable row level security;
revoke all on public.reading_lists from public,anon,authenticated;
grant select,delete on public.reading_lists to authenticated;
grant insert(book_key,title,page_refs) on public.reading_lists to authenticated;
create policy reading_lists_owner on public.reading_lists for all to authenticated
using(owner_id = (select auth.uid())) with check(owner_id = (select auth.uid()));
-- Possession of the unguessable link grants access to this reference list only.
create or replace function public.open_reading_list(p_id uuid)
returns table(title text, page_refs text[], expires_at timestamptz)
language sql security definer stable set search_path = '' as $$
  select l.title,l.page_refs,l.expires_at from public.reading_lists l
   where l.id=p_id and l.expires_at>now() and auth.uid() is not null;
$$;
revoke all on function public.open_reading_list(uuid) from public,anon;
grant execute on function public.open_reading_list(uuid) to authenticated;
