-- Team dashboard (TA-01 to TA-05). Requires the Gezondheidsmeter schema, the auth migration and pgcrypto.
-- No tables are created or changed. Only the backend calls these functions, with the user id from requireAuth.
-- Every function looks up the team of the admin itself, so another team can never be read or changed.
begin;

-- The team of an active team admin, or null for everyone else.
create function public.gm_team_of_admin(p_admin integer)
returns integer language sql stable security invoker set search_path = '' as $$
  select u.team_id from public.users u join public.teams t on t.id = u.team_id
  where u.id = p_admin and u.role = 'team_admin' and u.access_revoked_at is null and t.is_active;
$$;

-- TA-01, TA-02 and TA-04: licences, open invitations and members. Contains no health data of members.
create function public.gm_team_overview(p_admin integer)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  team integer := public.gm_team_of_admin(p_admin);
begin
  if team is null then
    return '{"error":"forbidden"}';
  end if;

  return jsonb_build_object(
    'team', (select t.name from public.teams t where t.id = team),
    'licenses', (
      select jsonb_build_object('total', l.total, 'inUse', l.in_use,
                                'outstanding', l.outstanding, 'available', l.available)
      from public.v_team_licenses l where l.team_id = team
    ),
    'invitations', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'label', i.label, 'code', i.code, 'token', i.token,
                                          'createdAt', i.created_at) order by i.created_at desc, i.id desc)
      from public.invitations i
      where i.team_id = team and i.used_at is null and i.deleted_at is null
    ), '[]'),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', u.id, 'firstName', u.first_name, 'lastName', u.last_name,
                                          'email', u.email, 'joinedAt', u.created_at,
                                          'revokedAt', u.access_revoked_at)
                       order by u.access_revoked_at is not null, u.last_name, u.first_name, u.id)
      from public.users u where u.team_id = team and u.role = 'gebruiker'
    ), '[]')
  );
end;
$$;

-- TA-02: an open invitation takes one licence, so a new one is refused when none is available.
create function public.gm_team_invite(p_admin integer, p_label text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  team integer := public.gm_team_of_admin(p_admin);
  invite public.invitations;
begin
  if team is null then
    return '{"error":"forbidden"}';
  end if;

  -- One invitation at a time per team, so two requests cannot both take the last licence.
  perform 1 from public.teams where id = team for update;

  if (select l.available from public.v_team_licenses l where l.team_id = team) < 1 then
    return '{"error":"no_license"}';
  end if;

  insert into public.invitations (team_id, label, code, token, created_by)
    values (team, p_label, upper(encode(extensions.gen_random_bytes(4), 'hex')),
            encode(extensions.gen_random_bytes(32), 'hex'), p_admin)
    returning * into invite;

  return jsonb_build_object('id', invite.id, 'label', invite.label, 'code', invite.code,
                            'token', invite.token, 'createdAt', invite.created_at);
end;
$$;

-- TA-03: only an unused invitation of the own team can be deleted. This frees the licence.
create function public.gm_team_invite_delete(p_admin integer, p_invitation integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  team integer := public.gm_team_of_admin(p_admin);
begin
  if team is null then
    return '{"error":"forbidden"}';
  end if;

  update public.invitations set deleted_at = now()
    where id = p_invitation and team_id = team and used_at is null and deleted_at is null;
  if not found then
    return '{"error":"not_found"}';
  end if;

  return '{"deleted":true}';
end;
$$;

-- TA-05: blocks a member of the own team and ends all sessions at once. Admins cannot be blocked here.
create function public.gm_team_member_revoke(p_admin integer, p_member integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  team integer := public.gm_team_of_admin(p_admin);
begin
  if team is null then
    return '{"error":"forbidden"}';
  end if;

  update public.users set access_revoked_at = now()
    where id = p_member and team_id = team and role = 'gebruiker' and access_revoked_at is null;
  if not found then
    return '{"error":"not_found"}';
  end if;

  delete from public.auth_sessions where user_id = p_member;
  update public.devices set revoked_at = now() where user_id = p_member and revoked_at is null;
  return '{"revoked":true}';
end;
$$;

revoke execute on function public.gm_team_of_admin, public.gm_team_overview, public.gm_team_invite,
  public.gm_team_invite_delete, public.gm_team_member_revoke from public, anon, authenticated;
grant execute on function public.gm_team_of_admin, public.gm_team_overview, public.gm_team_invite,
  public.gm_team_invite_delete, public.gm_team_member_revoke to service_role;
notify pgrst, 'reload schema';
commit;
