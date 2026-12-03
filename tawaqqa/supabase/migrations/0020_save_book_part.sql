-- Persist a single range under a row lock so parallel devices cannot overwrite other ranges.
create or replace function public.save_book_part(
  p_user uuid, p_job uuid, p_index integer, p_result jsonb
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  job public.book_jobs%rowtype;
  part jsonb;
begin
  select * into job from public.book_jobs where id = p_job and user_id = p_user for update;
  if not found or job.status <> 'running' or p_index < 0 or p_index >= jsonb_array_length(job.parts) then
    return null;
  end if;
  part := job.parts -> p_index;
  if part ->> 'status' = 'done' then return part -> 'result'; end if;
  update public.book_jobs
     set parts = jsonb_set(parts, array[p_index::text], part || jsonb_build_object('status','done','result',p_result)),
         updated_at = now()
   where id = p_job and user_id = p_user;
  return p_result;
end;
$$;
revoke all on function public.save_book_part(uuid,uuid,integer,jsonb) from public, anon, authenticated;
grant execute on function public.save_book_part(uuid,uuid,integer,jsonb) to service_role;
