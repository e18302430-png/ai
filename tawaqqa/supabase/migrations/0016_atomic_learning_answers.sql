-- 0016 — serialize answer writes so concurrent requests cannot lose student answers.
create or replace function public.record_learning_answer(
  p_user uuid,
  p_attempt uuid,
  p_index integer,
  p_choice integer
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_attempt public.learning_attempts%rowtype;
  v_answers jsonb;
  v_result jsonb;
  v_score integer;
  v_total integer;
  v_answered integer;
begin
  select * into v_attempt
  from public.learning_attempts
  where id = p_attempt and user_id = p_user
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  v_total := jsonb_array_length(v_attempt.questions);
  if p_index < 0 or p_index >= v_total or p_choice < 0 or p_choice > 3 then
    return jsonb_build_object('status', 'invalid_index');
  end if;

  if v_attempt.submitted_at is not null then
    return jsonb_build_object(
      'status', 'already_submitted',
      'result', jsonb_build_object('score', coalesce(v_attempt.score, 0), 'total', v_total, 'results', coalesce(v_attempt.results, '[]'::jsonb))
    );
  end if;

  if v_attempt.answers -> p_index <> 'null'::jsonb then
    if v_attempt.answers -> p_index = to_jsonb(p_choice) then
      select count(*) into v_answered
      from jsonb_array_elements(v_attempt.answers) as a(value)
      where a.value <> 'null'::jsonb;
      return jsonb_build_object('status', 'saved', 'answered', v_answered, 'total', v_total);
    end if;
    return jsonb_build_object('status', 'already_answered');
  end if;

  v_answers := jsonb_set(v_attempt.answers, array[p_index::text], to_jsonb(p_choice), false);
  select count(*) into v_answered
  from jsonb_array_elements(v_answers) as a(value)
  where a.value <> 'null'::jsonb;

  if v_answered < v_total then
    update public.learning_attempts set answers = v_answers where id = p_attempt;
    return jsonb_build_object('status', 'saved', 'answered', v_answered, 'total', v_total);
  end if;

  select
    count(*) filter (where (v_answers -> (q.ordinality - 1)::integer) = (q.item -> 'correct_option')),
    jsonb_agg(jsonb_build_object(
      'chosen', (v_answers -> (q.ordinality - 1)::integer),
      'correct_option', q.item -> 'correct_option',
      'correct', (v_answers -> (q.ordinality - 1)::integer) = (q.item -> 'correct_option'),
      'explanation', q.item -> 'explanation'
    ) order by q.ordinality)
  into v_score, v_result
  from jsonb_array_elements(v_attempt.questions) with ordinality as q(item, ordinality);

  update public.learning_attempts
  set answers = v_answers, score = v_score, results = v_result, submitted_at = now()
  where id = p_attempt;

  return jsonb_build_object(
    'status', 'completed', 'answered', v_total, 'total', v_total,
    'result', jsonb_build_object('score', v_score, 'total', v_total, 'results', v_result)
  );
end;
$$;

revoke all on function public.record_learning_answer(uuid, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.record_learning_answer(uuid, uuid, integer, integer) to service_role;

insert into public.app_meta(key, value) values ('schema_version', '16')
on conflict (key) do update set value = excluded.value, updated_at = now();
