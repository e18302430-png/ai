-- 0018 — explicit admin-only policy for source registry.
-- The table remains ungranted to anon/authenticated; service_role accesses it server-side.
create policy "admin manage knowledge sources"
  on public.knowledge_sources
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
