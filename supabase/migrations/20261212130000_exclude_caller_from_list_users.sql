-- The admin users list (GET /api/users) no longer includes the admin who asks
-- for it: an admin manages the other accounts, and cannot block or change their
-- own from the list.
--
-- Replaces list_users from 20261212120000 and changes nothing but the filter:
-- the checks of the caller, the pagination limits, the order and the result are
-- the same. The filter is in both the count and the page, so total and pages
-- agree. The grants are repeated because they are part of what this function is
-- allowed to do.
--
-- Does not touch profiles, RLS, handle_new_user, the helpers or the privilege
-- triggers.

create or replace function public.list_users(p_limit integer, p_offset integer)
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
      where p.id <> auth.uid()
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
          order by page.created_at desc, page.id desc
        ),
        '[]'::jsonb
      )
      from (
        select p.id, p.first_name, p.last_name, u.email, p.role, p.status,
          p.created_at
        from public.profiles p
        join auth.users u on u.id = p.id
        where p.id <> auth.uid()
        order by p.created_at desc, p.id desc
        limit p_limit offset p_offset
      ) page
    )
  );
end;
$$;

revoke execute on function public.list_users(integer, integer) from public, anon;
grant execute on function public.list_users(integer, integer) to authenticated;
