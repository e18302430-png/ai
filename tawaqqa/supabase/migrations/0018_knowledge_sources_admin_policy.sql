-- 0018 — explicit admin-only policy for source registry.
-- The table remains ungranted to anon/authenticated; service_role accesses it server-side.
create policy "admin manage knowledge sources"
  on public.knowledge_sources
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

insert into public.app_meta(key, value) values ('schema_version', '18') on conflict (key) do update set value = excluded.value, updated_at = now();
