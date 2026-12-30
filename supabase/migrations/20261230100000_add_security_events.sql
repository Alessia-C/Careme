-- Audit log of the sensitive events that admin_actions does not cover
-- (issue #295): failed logins, password resets and changes, and the deletion of
-- an account by its owner.
--
-- Rows hold no email, password, token or request body. user_id is null when the
-- event has no known user (a failed login, a reset request) so that the log does
-- not reveal which emails are registered. ip is truncated by the API (/24 for
-- IPv4, /48 for IPv6) and is null when it is not known.
--
-- Does not touch profiles, products, RLS helpers or privilege triggers.

-- Fails here, changing nothing, instead of at the scheduling step below.
do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron')
  then
    raise exception 'pg_cron is not available on this project';
  end if;
end;
$$;

-- No foreign key on purpose: a row must outlive the account.
create table public.security_events (
  id bigint generated always as identity primary key,
  event_type text not null
    check (event_type in (
      'login_failed',
      'password_reset_requested',
      'password_reset_completed',
      'password_changed',
      'account_deleted_by_user'
    )),
  user_id uuid,
  ip text,
  created_at timestamptz not null default now()
);

-- Needed by the purge below.
create index security_events_created_at_idx
  on public.security_events (created_at);

-- Same model as admin_actions: signed-in users get no write privilege and no
-- write policy. The API writes with the service role, which bypasses RLS, and
-- delete_own_account() writes as its owner.
alter table public.security_events enable row level security;
revoke all on table public.security_events from anon, authenticated;
revoke all on sequence public.security_events_id_seq from anon, authenticated;
grant select on table public.security_events to authenticated;

create policy "Admins can view security events"
  on public.security_events for select
  using (public.is_admin());

-- Retention: 90 days (provisional, to be aligned with the privacy policy, issue
-- #297). No client role can run it: only the scheduled job below does.
create function public.purge_security_events()
returns void
language sql
set search_path = ''
as $$
  delete from public.security_events
  where created_at < now() - interval '90 days';
$$;

revoke execute on function public.purge_security_events() from public, anon, authenticated;

-- Every day at 03:30 UTC. Scheduling a job with an existing name replaces it.
create extension if not exists pg_cron;

select cron.schedule(
  'purge-security-events',
  '30 3 * * *',
  'select public.purge_security_events()'
);

-- delete_own_account() as defined in 20261128100000_add_delete_own_account.sql,
-- with one addition: the deletion is recorded before it returns, in the same
-- transaction. If the log cannot be written the exception rolls the whole
-- deletion back. Every check is the one of the original.
create or replace function public.delete_own_account()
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

  -- No ip: the database only sees the address of the API, not the caller's.
  insert into public.security_events (event_type, user_id)
  values ('account_deleted_by_user', caller_id);

  return true;
end;
$$;
