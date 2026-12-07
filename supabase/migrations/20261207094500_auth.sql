-- Requires the Gezondheidsmeter schema and pgcrypto in extensions.
begin;

create table public.auth_sessions (
  user_id integer not null references public.users(id) on delete cascade,
  access_hash text primary key check (length(access_hash) = 64),
  refresh_hash text not null unique check (length(refresh_hash) = 64),
  access_expires_at timestamptz not null default now() + interval '15 minutes',
  expires_at timestamptz not null default now() + interval '30 days',
  check (access_hash <> refresh_hash)
);

create index auth_sessions_user on public.auth_sessions (user_id);
create index auth_sessions_expiry on public.auth_sessions (expires_at);
alter table public.auth_sessions enable row level security;
revoke all on public.auth_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.auth_sessions to service_role;

-- A registration consumes exactly one invitation, including under concurrent requests.
create function public.gm_register(
  p_invitation text, p_email text, p_password text, p_first_name text,
  p_last_name text, p_birth_date date, p_privacy_version text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  invite public.invitations;
  new_user integer;
begin
  select i.* into invite from public.invitations i
    join public.teams t on t.id = i.team_id
    where i.token = p_invitation and i.used_at is null and i.deleted_at is null
      and t.is_active
    for update of i, t;
  if not found or p_birth_date > current_date then
    return '{"error":"registration_denied"}';
  end if;

  insert into public.users (team_id, email, password_hash, first_name, last_name,
                            birth_date, privacy_accepted_at, privacy_version)
    values (invite.team_id, p_email, extensions.crypt(p_password, extensions.gen_salt('bf', 12)),
            p_first_name, p_last_name, p_birth_date, now(), p_privacy_version)
    returning id into new_user;
  update public.invitations set used_at = now(), used_by = new_user where id = invite.id;
  return '{"registered":true}';
exception when unique_violation then
  return '{"error":"registration_denied"}';
end;
$$;

create function public.gm_login(
  p_email text, p_password text, p_access text, p_refresh text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  account public.users;
  salt text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_email, 0));
  if (select count(*) from public.login_attempts where email = p_email
      and attempted_at > now() - interval '15 minutes') >= 5 then
    return '{"error":"rate_limited"}';
  end if;

  select * into account from public.users where email = p_email for update;
  -- pgcrypto uses $2a$ for bcrypt. The existing PHP hashes use $2y$.
  salt := coalesce(regexp_replace(account.password_hash, '^\$2[yb]\$', '$2a$'),
                   extensions.gen_salt('bf', 10));
  if extensions.crypt(p_password, salt) is distinct from salt
      or account.id is null or account.access_revoked_at is not null
      or (account.team_id is not null and not exists (
        select 1 from public.teams where id = account.team_id and is_active
      )) then
    insert into public.login_attempts (email) values (p_email);
    return '{"error":"unauthorized"}';
  end if;

  delete from public.login_attempts where email = p_email;
  delete from public.auth_sessions where expires_at <= now();
  insert into public.auth_sessions (user_id, access_hash, refresh_hash)
    values (account.id, p_access, p_refresh);
  return jsonb_build_object('mustChangePassword', account.must_change_password);
end;
$$;

create function public.gm_session(
  p_action text, p_hash text, p_access text default null, p_refresh text default null,
  p_password text default null, p_new_password text default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  account public.users;
  session_row public.auth_sessions;
  salt text;
begin
  if p_action = 'logout' then
    delete from public.auth_sessions where refresh_hash = p_hash;
    return '{"loggedOut":true}';
  end if;

  if p_action = 'refresh' then
    select * into session_row from public.auth_sessions
      where refresh_hash = p_hash and expires_at > now() for update;
  else
    select * into session_row from public.auth_sessions
      where access_hash = p_hash and access_expires_at > now() and expires_at > now();
  end if;
  if not found then
    return '{"error":"unauthorized"}';
  end if;

  select u.* into account from public.users u
    left join public.teams t on t.id = u.team_id
    where u.id = session_row.user_id and u.access_revoked_at is null
      and (u.team_id is null or t.is_active);
  if not found then
    delete from public.auth_sessions where user_id = session_row.user_id;
    return '{"error":"unauthorized"}';
  end if;

  if p_action = 'refresh' then
    update public.auth_sessions
      set access_hash = p_access, refresh_hash = p_refresh,
          access_expires_at = least(now() + interval '15 minutes', expires_at)
      where refresh_hash = p_hash;
    return jsonb_build_object('mustChangePassword', account.must_change_password,
      'expiresIn', least(900, floor(extract(epoch from session_row.expires_at - now()))));
  elsif p_action = 'password' then
    salt := regexp_replace(account.password_hash, '^\$2[yb]\$', '$2a$');
    if extensions.crypt(p_password, salt) is distinct from salt then
      return '{"error":"unauthorized"}';
    end if;
    update public.users set password_hash = extensions.crypt(p_new_password, extensions.gen_salt('bf', 12)),
      must_change_password = false where id = account.id and password_hash = account.password_hash;
    if not found then
      return '{"error":"unauthorized"}';
    end if;
    delete from public.auth_sessions where user_id = account.id;
    return '{"changed":true}';
  elsif p_action = 'me' then
    return jsonb_build_object('id', account.id, 'email', account.email,
      'firstName', account.first_name, 'lastName', account.last_name,
      'role', account.role, 'teamId', account.team_id,
      'mustChangePassword', account.must_change_password);
  end if;
  return '{"error":"unauthorized"}';
end;
$$;

revoke execute on function public.gm_register, public.gm_login, public.gm_session
  from public, anon, authenticated;
grant execute on function public.gm_register, public.gm_login, public.gm_session to service_role;
notify pgrst, 'reload schema';
commit;
