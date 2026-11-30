-- 0007 — human-voice lecture podcasts: new usage kind 'voice'.
alter table public.usage_counters drop constraint if exists usage_counters_kind_check;
alter table public.usage_counters add constraint usage_counters_kind_check
  check (kind in ('analysis','tutor','scan','tutor_daily','qbank','book','grade','audio','voice'));
