-- Team figures (TA-07). Requires the team migration (20261216120000_team.sql).
-- No tables are created or changed. Only the backend calls these functions, with the user id from requireAuth.
-- Privacy: the result has averages of the whole team only. With fewer than 5 participants in a week,
-- nothing of that week leaves the database, not even the number of participants.
begin;

-- The figures of one team in one week, starting on Monday p_start. Null with fewer than p_minimum participants.
-- A member whose access was revoked later still counts for the weeks before that. Otherwise the figures of a
-- past week would change after revoking one person, and the difference would reveal the score of that person.
create function public.gm_team_week(p_team integer, p_start date, p_minimum integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with members as (
    select u.id from public.users u
    where u.team_id = p_team and u.role = 'gebruiker'
      and (u.created_at at time zone 'Europe/Amsterdam')::date < p_start + 7
      and (u.access_revoked_at is null or (u.access_revoked_at at time zone 'Europe/Amsterdam')::date >= p_start)
  ), week_checkins as (
    select c.id, c.user_id, c.total_score from public.checkins c join members m on m.id = c.user_id
    where c.checkin_date >= p_start and c.checkin_date < p_start + 7
  ), totals as (
    -- First the average per person, so someone with seven check-ins does not count more than someone with one.
    select avg(c.total_score) as score from week_checkins c group by c.user_id
  ), pillar_people as (
    select s.pillar_id, avg(s.score) as score
    from week_checkins c join public.checkin_pillar_scores s on s.checkin_id = c.id
    group by s.pillar_id, c.user_id
  ), pillar_scores as (
    select pillar_id, round(avg(score))::integer as score
    from pillar_people group by pillar_id having count(*) >= p_minimum
  )
  select jsonb_build_object(
    'score', round(avg(t.score))::integer,
    'participants', count(*),
    'members', (select count(*) from members),
    'pillars', coalesce((select jsonb_object_agg(p.pillar_id, p.score) from pillar_scores p), '{}')
  )
  from totals t having count(*) >= p_minimum;
$$;

-- TA-07: the last complete week (Monday to Sunday) and the week before it, in Europe/Amsterdam.
create function public.gm_team_stats(p_admin integer)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  minimum constant integer := 5;
  team integer := public.gm_team_of_admin(p_admin);
  week date := date_trunc('week', now() at time zone 'Europe/Amsterdam')::date - 7;
begin
  if team is null then
    return '{"error":"forbidden"}';
  end if;

  return jsonb_build_object(
    'minimum', minimum,
    'weekStart', week,
    'weekEnd', week + 6,
    'thresholds', (
      select jsonb_build_object('sufficientFrom', t.sufficient_from, 'goodFrom', t.good_from)
      from public.score_thresholds t where t.id = 1
    ),
    'pillars', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.sort_order) from public.pillars p
    ), '[]'),
    'current', public.gm_team_week(team, week, minimum),
    'previous', public.gm_team_week(team, week - 7, minimum)
  );
end;
$$;

revoke execute on function public.gm_team_week, public.gm_team_stats from public, anon, authenticated;
grant execute on function public.gm_team_week, public.gm_team_stats to service_role;
notify pgrst, 'reload schema';
commit;
