-- Self-service account deletion (DELETE /api/account).
--
-- The function runs as its owner because authenticated users have no rights on
-- the auth schema. It takes no parameter: the only account it can delete is the
-- one of the JWT of the caller (auth.uid()).
--
-- Deleting the auth.users row removes the profile and the products through the
-- existing "on delete cascade" foreign keys. auth.audit_log_entries has no
-- foreign key to the user, so its rows are deleted explicitly. Everything runs
-- in one transaction: either all of it is deleted or nothing is.
--
-- Does not touch RLS, handle_new_user, the helpers or the privilege triggers.
-- No delete policy is added on profiles: this function is the only way in.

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

create function public.delete_own_account()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
begin
  -- security definer bypasses RLS, so the rules are checked here: only an
  -- active user with the 'user' role. Anyone else gets false.
  -- The lock keeps role and status unchanged until the deletion is committed.
  perform 1 from public.profiles
  where id = caller_id and role = 'user' and status = 'active'
  for update;

  if not found then
    return false;
  end if;

  -- A JWT stays valid until it expires, even after its session is revoked
  -- (logout, password change), and PostgREST does not check that: the function
  -- can be called without the API, so it requires a live session itself.
  perform 1 from auth.sessions
  where id = (auth.jwt() ->> 'session_id')::uuid
    and user_id = caller_id
    and (not_after is null or not_after > now());

  if not found then
    return false;
  end if;

  -- Entries made by the user, and entries about them made by someone else.
  -- Matched by id only, never by email, which another account may reuse.
  delete from auth.audit_log_entries
  where payload ->> 'actor_id' = caller_id::text
    or payload -> 'traits' ->> 'user_id' = caller_id::text;

  delete from auth.users where id = caller_id;

  -- Returning false here would commit the deletion of the audit entries alone:
  -- the exception rolls everything back.
  if not found then
    raise exception 'The account could not be deleted';
  end if;

  return true;
end;
$$;

revoke execute on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
