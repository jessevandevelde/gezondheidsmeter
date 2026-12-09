-- Daily check-in (U-05, U-06, U-20). Requires the Gezondheidsmeter schema. No tables are created or changed.
-- Only the backend calls these functions, with the user id from requireAuth.
-- The scores are calculated in server/src/score/score.ts. A calendar day is a day in Europe/Amsterdam.
begin;

-- Active questions with options, ranges and thresholds, and whether the user already checked in today.
create function public.gm_checkin_questions(p_user integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'date', (now() at time zone 'Europe/Amsterdam')::date,
    'checkedIn', exists (
      select 1 from public.checkins c
      where c.user_id = p_user and c.checkin_date = (now() at time zone 'Europe/Amsterdam')::date
    ),
    'thresholds', (
      select jsonb_build_object('sufficientFrom', t.sufficient_from, 'goodFrom', t.good_from)
      from public.score_thresholds t where t.id = 1
    ),
    'pillars', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'description', p.description)
                       order by p.sort_order)
      from public.pillars p
    ), '[]'),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'pillarId', q.pillar_id, 'text', q.text, 'type', q.type, 'unit', q.unit,
        'minValue', q.min_value, 'maxValue', q.max_value,
        'options', coalesce((
          select jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'score', o.score)
                           order by o.sort_order, o.id)
          from public.question_options o where o.question_id = q.id
        ), '[]'),
        'ranges', coalesce((
          select jsonb_agg(jsonb_build_object('minValue', r.min_value, 'maxValue', r.max_value, 'score', r.score)
                           order by r.min_value)
          from public.question_ranges r where r.question_id = q.id
        ), '[]')
      ) order by p.sort_order, q.sort_order, q.id)
      from public.questions q join public.pillars p on p.id = q.pillar_id
      where q.is_active
    ), '[]')
  );
$$;

-- Saves a complete check-in in one transaction. A second check-in on the same day returns duplicate
-- and changes nothing, so sending twice gives one check-in. A missed day cannot be made up:
-- the date is always today and is set here, not by the client.
create function public.gm_checkin_submit(p_user integer, p_answers jsonb, p_pillars jsonb, p_total integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Amsterdam')::date;
  yesterday_streak integer;
  new_streak integer;
  new_checkin integer;
  new_answer integer;
  given record;
begin
  -- One check-in at a time per user, so the streak is read and written together.
  perform pg_advisory_xact_lock(hashtextextended('gm_checkin:' || p_user, 0));

  if exists (select 1 from public.checkins where user_id = p_user and checkin_date = today) then
    return '{"duplicate":true}';
  end if;

  select streak into yesterday_streak from public.checkins
    where user_id = p_user and checkin_date = today - 1;
  new_streak := coalesce(yesterday_streak, 0) + 1;

  insert into public.checkins (user_id, checkin_date, total_score, streak, longest_streak)
    values (p_user, today, p_total, new_streak, greatest(new_streak, coalesce(
      (select max(longest_streak) from public.checkins where user_id = p_user), 0)))
    returning id into new_checkin;

  for given in
    select * from jsonb_to_recordset(p_answers)
      as a("questionId" integer, "optionIds" jsonb, value numeric, score numeric)
  loop
    insert into public.answers (checkin_id, question_id, value_number, score)
      values (new_checkin, given."questionId", given.value, given.score)
      returning id into new_answer;

    insert into public.answer_options (answer_id, option_id)
      select new_answer, o.id::integer
      from jsonb_array_elements_text(coalesce(given."optionIds", '[]')) as o(id);
  end loop;

  insert into public.checkin_pillar_scores (checkin_id, pillar_id, score)
    select new_checkin, p."pillarId", p.score
    from jsonb_to_recordset(p_pillars) as p("pillarId" smallint, score smallint);

  return jsonb_build_object('checkinId', new_checkin);
end;
$$;

-- Today's result of the user. The server picks the label and the matching text with the current thresholds.
create function public.gm_checkin_result(p_user integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce((
    select jsonb_build_object(
      'checkedIn', true, 'date', c.checkin_date, 'total', c.total_score,
      'streak', c.streak, 'longestStreak', c.longest_streak,
      'thresholds', (
        select jsonb_build_object('sufficientFrom', t.sufficient_from, 'goodFrom', t.good_from)
        from public.score_thresholds t where t.id = 1
      ),
      'pillars', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'score', s.score,
          'texts', coalesce((
            select jsonb_object_agg(pt.label, pt.explanation)
            from public.pillar_texts pt where pt.pillar_id = p.id
          ), '{}')
        ) order by p.sort_order)
        from public.checkin_pillar_scores s join public.pillars p on p.id = s.pillar_id
        where s.checkin_id = c.id
      ), '[]')
    )
    from public.checkins c
    where c.user_id = p_user and c.checkin_date = (now() at time zone 'Europe/Amsterdam')::date
  ), '{"checkedIn":false}');
$$;

revoke execute on function public.gm_checkin_questions, public.gm_checkin_submit, public.gm_checkin_result
  from public, anon, authenticated;
grant execute on function public.gm_checkin_questions, public.gm_checkin_submit, public.gm_checkin_result
  to service_role;
notify pgrst, 'reload schema';
commit;
