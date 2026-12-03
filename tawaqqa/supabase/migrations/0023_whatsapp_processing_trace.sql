alter table public.whatsapp_events
  add column if not exists trace_id uuid,
  add column if not exists elapsed_ms integer,
  add column if not exists accepted_count integer,
  add column if not exists failed_count integer;
