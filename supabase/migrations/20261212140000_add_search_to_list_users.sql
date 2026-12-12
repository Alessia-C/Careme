-- The admin users list (GET /api/users) can be searched: p_search is looked for,
-- ignoring the case, anywhere in the first name, the last name or the email (a
-- user matches if it is in at least one of them). The email lives in
-- auth.users, so the search has to run here and not in the API.
--
-- Replaces list_users from 20261212130000 and changes nothing but the search:
-- the checks of the caller, the exclusion of the caller, the pagination limits,
-- the order and the result are the same. The filter is in both the count and
-- the page, so total and pages agree. The grants are repeated because they are
-- part of what this function is allowed to do.
--
-- The signature changes, so the old function is dropped first: a plain
-- create or replace would leave both, and the old one would stay callable.
--
-- Does not touch profiles, RLS, handle_new_user, the helpers or the privilege
-- triggers.

drop function public.list_users(integer, integer);

create function public.list_users(
  p_limit integer,
  p_offset integer,
  p_search text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_term text := nullif(btrim(p_search), '');
  v_pattern text;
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

  -- 100 mirrors SEARCH_MAX_LENGTH in shared/search.ts.
  if char_length(v_term) > 100 then
    raise exception 'Invalid search' using errcode = '22023';
  end if;

  -- The term is data, never a pattern: the characters that are wildcards in
  -- ilike (\ % _) are escaped, the backslash first.
  if v_term is not null then
    v_pattern := '%'
      || replace(replace(replace(v_term, '\', '\\'), '%', '\%'), '_', '\_')
      || '%';
  end if;

  return jsonb_build_object(
    'total', (
      select count(*)
      from public.profiles p
      join auth.users u on u.id = p.id
      where p.id <> auth.uid()
        and (
          v_pattern is null
          or p.first_name ilike v_pattern
          or p.last_name ilike v_pattern
          or u.email ilike v_pattern
        )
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
          and (
            v_pattern is null
            or p.first_name ilike v_pattern
            or p.last_name ilike v_pattern
            or u.email ilike v_pattern
          )
        order by p.created_at desc, p.id desc
        limit p_limit offset p_offset
      ) page
    )
  );
end;
$$;

revoke execute on function public.list_users(integer, integer, text)
  from public, anon;
grant execute on function public.list_users(integer, integer, text)
  to authenticated;
