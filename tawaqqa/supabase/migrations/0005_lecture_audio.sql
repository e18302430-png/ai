-- 0005 — recorded lectures («سجّل المحاضرة»): new usage kind 'audio', and audio files in the uploads bucket.
alter table public.usage_counters drop constraint if exists usage_counters_kind_check;
alter table public.usage_counters add constraint usage_counters_kind_check
  check (kind in ('analysis','tutor','scan','tutor_daily','qbank','book','grade','audio'));

-- Audio recordings are up to 25 MB (the browser uploads them straight to Storage; the API
-- downloads, transcribes and deletes them). Raise the bucket's per-file limit and allow audio types.
update storage.buckets
   set file_size_limit = 26214400,
       allowed_mime_types = null
 where id = 'uploads';
