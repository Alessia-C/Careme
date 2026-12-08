-- Deletion of a user by an admin (DELETE /api/users/:id) and a log of the
-- deletions, blocks and unblocks made by admins.
--
-- The function runs as its owner because authenticated users have no rights on
-- the auth schema. Only an active admin with a live session can use it, and only
-- on an account with role 'user': admins can be blocked, not deleted.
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

-- Ids only, no names or emails. No foreign keys on purpose: a row must outlive
-- both accounts.
create table public.admin_actions (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  target_id uuid not null,
  action text not null check (action in ('delete', 'block', 'unblock')),
  created_at timestamptz not null default now()
);

-- Rows are written only by the security definer functions below. Signed-in
-- users get no write privilege and no write policy, so not even an admin can
-- add, change or remove a row through the API.
alter table public.admin_actions enable row level security;
revoke all on table public.admin_actions from anon, authenticated;
grant select on table public.admin_actions to authenticated;

create policy "Admins can view admin actions"
  on public.admin_actions for select
  using (public.is_admin());

-- Blocks and unblocks are logged by a trigger, so a change made straight on
-- PostgREST is recorded too. auth.uid() is null for the service role and the SQL
-- editor: those changes have no admin to record.
create function public.log_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    insert into public.admin_actions (actor_id, target_id, action)
    values (
      auth.uid(),
      new.id,
      case new.status when 'blocked' then 'block' else 'unblock' end
    );
  end if;
  return null;
end;
$$;

revoke execute on function public.log_status_change() from public, anon, authenticated;

create trigger profiles_log_status_change
  after update on public.profiles
  for each row
  when (old.status is distinct from new.status)
  execute function public.log_status_change();

-- Returns 'deleted', 'not_found', 'target_is_admin' or 'forbidden'.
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

  -- Only a 'user' can be deleted, which also excludes the caller. The lock
  -- keeps the role unchanged until the deletion is committed. Admin rows are not
  -- locked, so two admins naming each other cannot deadlock.
  perform 1 from public.profiles
  where id = p_user_id and role = 'user'
  for update;

  if not found then
    perform 1 from public.profiles where id = p_user_id;
    if found then
      return 'target_is_admin';
    end if;
    return 'not_found';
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

  insert into public.admin_actions (actor_id, target_id, action)
  values (caller_id, p_user_id, 'delete');

  return 'deleted';
end;
$$;

revoke execute on function public.delete_user(uuid) from public, anon;
grant execute on function public.delete_user(uuid) to authenticated;
