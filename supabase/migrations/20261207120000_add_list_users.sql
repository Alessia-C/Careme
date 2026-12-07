-- Admin list of all users (GET /api/users).
--
-- The emails live in auth.users, on which authenticated users have no rights,
-- so the function runs as its owner. security definer also bypasses RLS and the
-- function can be called without the API (/rest/v1/rpc/list_users): it checks
-- the caller and its parameters itself.
--
-- It returns one jsonb object, so the total is known also for a page after the
-- last one and comes from the same snapshot as the page. A caller who is not
-- allowed gets null.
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

create function public.list_users(p_limit integer, p_offset integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Only an active admin.
  if not public.is_admin() then
    return null;
  end if;

  -- A JWT stays valid until it expires, even after its session is revoked, and
  -- PostgREST does not check that: require a live session.
  perform 1 from auth.sessions
  where id = (auth.jwt() ->> 'session_id')::uuid
    and user_id = auth.uid()
    and (not_after is null or not_after > now());

  if not found then
    return null;
  end if;

  -- 20 mirrors USERS_MAX_LIMIT in shared/users.ts.
  if p_limit is null or p_limit not between 1 and 20
    or p_offset is null or p_offset < 0
  then
    raise exception 'Invalid pagination' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'total', (
      select count(*)
      from public.profiles p
      join auth.users u on u.id = p.id
    ),
    'users', (
      -- The order is repeated in jsonb_agg: the aggregate does not have to keep
      -- the one of the subquery. id breaks the ties, so the pages are stable.
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', page.id,
            'first_name', coalesce(page.first_name, ''),
            'last_name', coalesce(page.last_name, ''),
            'email', page.email,
            'role', page.role,
            'status', page.status
          )
          order by lower(page.last_name) nulls last,
            lower(page.first_name) nulls last,
            page.id
        ),
        '[]'::jsonb
      )
      from (
        select p.id, p.first_name, p.last_name, u.email, p.role, p.status
        from public.profiles p
        join auth.users u on u.id = p.id
        order by lower(p.last_name) nulls last,
          lower(p.first_name) nulls last,
          p.id
        limit p_limit offset p_offset
      ) page
    )
  );
end;
$$;

revoke execute on function public.list_users(integer, integer) from public, anon;
grant execute on function public.list_users(integer, integer) to authenticated;
