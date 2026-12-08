-- Detail of one user for an admin (GET /api/users/:id).
--
-- Same reasons and checks as list_users: the email lives in auth.users, so the
-- function runs as its owner. security definer also bypasses RLS and the
-- function can be called without the API (/rest/v1/rpc/get_user): it checks the
-- caller itself.
--
-- It returns {"user": {...}}, or {"user": null} when no user has the id. A
-- caller who is not allowed gets null, so the two cases cannot be confused.
--
-- The session check, written inline in the earlier functions, becomes the helper
-- has_live_session. Those functions are left as they are.
--
-- Does not touch profiles, RLS, handle_new_user, the helpers or the privilege
-- triggers.

-- Fails here, changing nothing, instead of on the first request.
do $$
begin
  if not has_table_privilege('auth.users', 'select')
    or not has_table_privilege('auth.sessions', 'select')
  then
    raise exception 'The migration role lacks privileges on the auth tables';
  end if;
end;
$$;

-- A JWT stays valid until it expires, even after its session is revoked, and
-- PostgREST does not check that. Only the security definer functions call this,
-- as their owner: no client role may execute it.
create function public.has_live_session()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions
    where id = (auth.jwt() ->> 'session_id')::uuid
      and user_id = auth.uid()
      and (not_after is null or not_after > now())
  );
$$;

revoke execute on function public.has_live_session()
  from public, anon, authenticated;

create function public.get_user(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Only an active admin with a live session.
  if not public.is_admin() or not public.has_live_session() then
    return null;
  end if;

  return jsonb_build_object(
    'user', (
      select jsonb_build_object(
        'id', p.id,
        'first_name', coalesce(p.first_name, ''),
        'last_name', coalesce(p.last_name, ''),
        'email', u.email,
        'role', p.role,
        'status', p.status
      )
      from public.profiles p
      join auth.users u on u.id = p.id
      where p.id = p_user_id
    )
  );
end;
$$;

revoke execute on function public.get_user(uuid) from public, anon;
grant execute on function public.get_user(uuid) to authenticated;
