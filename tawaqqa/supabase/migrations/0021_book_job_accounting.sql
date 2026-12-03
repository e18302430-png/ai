-- A caller-generated operation ID survives retries. The job and its charge commit together.
create or replace function public.start_book_job(p_user uuid, p_job uuid, p_payload jsonb, p_free int, p_paid int)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  job public.book_jobs%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_job::text, 0));
  select * into job from public.book_jobs where id = p_job;
  if found then
    if job.user_id <> p_user then raise exception 'operation unavailable'; end if;
    return to_jsonb(job);
  end if;
  if split_part(p_payload->>'path','/',1) is distinct from p_user::text then raise exception 'invalid path'; end if;
  if not public.consume_usage(p_user, 'book', p_free, p_paid) then return null; end if;
  insert into public.book_jobs(id,user_id,path,name,pages,parts,lang,topic_names,analysis_id)
  values(p_job,p_user,p_payload->>'path',p_payload->>'name',(p_payload->>'pages')::int,
         p_payload->'parts',p_payload->>'lang',p_payload->'topic_names',p_payload->>'analysis_id')
  returning * into job;
  return to_jsonb(job);
end;
$$;
revoke all on function public.start_book_job(uuid,uuid,jsonb,int,int) from public,anon,authenticated;
grant execute on function public.start_book_job(uuid,uuid,jsonb,int,int) to service_role;

create or replace function public.fail_unreadable_book(p_user uuid, p_job uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.book_jobs set status='failed', updated_at=now()
   where id=p_job and user_id=p_user and status='running'
     and not exists(select 1 from jsonb_array_elements(parts) part where part->>'status'='done');
  if not found then return false; end if;
  perform public.refund_usage(p_user, 'book');
  return true;
end;
$$;
revoke all on function public.fail_unreadable_book(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fail_unreadable_book(uuid,uuid) to service_role;
