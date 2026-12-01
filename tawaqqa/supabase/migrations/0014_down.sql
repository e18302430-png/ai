-- Rollback for 0014 (drops only what 0014 created).
drop table if exists public.whatsapp_events;
drop table if exists public.whatsapp_link_codes;
drop table if exists public.whatsapp_links;
drop table if exists public.academic_messages;
drop table if exists public.academic_conversations;
delete from public.app_meta where key = 'schema_version';
