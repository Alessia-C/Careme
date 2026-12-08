-- Deletion of a user by an admin (DELETE /api/users/:id).
--
-- The function runs as its owner because authenticated users have no rights on
-- the auth schema. It can delete any account but the one of the caller, and only
-- for an active admin with a live session.
--
-- Deleting the auth.users row removes the profile and the products through the
-- existing "on delete cascade" foreign keys. auth.audit_log_entries has no
-- foreign key to the user, so its rows are deleted explicitly. Everything runs
-- in one transaction: either all of it is deleted or nothing is.
--
-- Does not touch RLS, handle_new_user, the helpers or the privilege triggers.
-- No delete policy is added on profiles.

-- Fails here, changing nothing, instead of on the first deletion request.
-- A delete with a where clause needs select too.
do $$
begin
  if not has_table_privilege('auth.users', 'select')
    or not has_table_privilege('auth.users', 'delete')
    or not has_table_privilege('auth.audit_log_entries', 'select')
    or not has_table_privilege('auth.audit_log_entries', 'delete')
    or not has_table_privilege('auth.sessions', 'select')
  then
    raise exception 'The migration role lacks privileges on the auth tables';
  end if;
end;
$$;

-- Returns 'deleted', 'not_found' or 'forbidden'.
create function public.delete_user(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
begin
  -- security definer bypasses RLS, so the rules are checked here.
  -- The lock keeps the caller an active admin until the deletion is committed.
  -- Two admins deleting each other at the same moment cannot both succeed.
  perform 1 from public.profiles
  where id = caller_id and role = 'admin' and status = 'active'
  for update;

  if not found then
    return 'forbidden';
  end if;

  -- A JWT stays valid until it expires, even after its session is revoked, and
  -- the function can be called without the API: it requires a live session.
  perform 1 from auth.sessions
  where id = (auth.jwt() ->> 'session_id')::uuid
    and user_id = caller_id
    and (not_after is null or not_after > now());

  if not found then
    return 'forbidden';
  end if;

  if p_user_id = caller_id then
    return 'forbidden';
  end if;

  delete from auth.users where id = p_user_id;

  if not found then
    return 'not_found';
  end if;

  -- Entries made by the user, and entries about them made by someone else.
  -- Matched by id only, never by email, which another account may reuse.
  delete from auth.audit_log_entries
  where payload ->> 'actor_id' = p_user_id::text
    or payload -> 'traits' ->> 'user_id' = p_user_id::text;

  return 'deleted';
end;
$$;

revoke execute on function public.delete_user(uuid) from public, anon;
grant execute on function public.delete_user(uuid) to authenticated;
