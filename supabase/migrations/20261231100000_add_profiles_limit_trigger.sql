-- Emergency cap of 1000 accounts (#304), mirroring MAX_ACCOUNTS in
-- shared/accounts.ts. It is not a user limit: it turns "the free database
-- quota is full and the whole project answers 402" into "signup is closed".
-- Unconfirmed accounts count too, since they already have a profile.
--
-- handle_new_user inserts the profile when Auth creates a user, so a refusal
-- here makes Auth fail the signup and the admin creation alike. Auth hides the
-- error behind its own generic one; the API maps that one to a closed signup.
--
-- The advisory lock serializes every insert on profiles until the end of the
-- transaction, so two signups at 999 accounts cannot both pass the count. The
-- key is fixed because the limit is global, not per user. It closes the race
-- only in READ COMMITTED, the default: in REPEATABLE READ or SERIALIZABLE the
-- snapshot is taken before the lock.
--
-- The lock is held until the end of Auth's transaction, so a queue of signups
-- would wait on it with no end: lock_timeout (local to this transaction) makes
-- a request that waits more than 5 seconds fail instead. Auth then answers its
-- generic database error, like any refusal.
--
-- SECURITY DEFINER: with RLS a caller would count only their own row, and the
-- insert comes from handle_new_user with no signed-in user at all. It reads
-- nothing but a count and its search_path is empty, so it exposes no data. The
-- error carries its own SQLSTATE (LP002, ACCOUNT_LIMIT_ERROR_CODE).
--
-- Does not touch handle_new_user, RLS or the privilege triggers of profiles:
-- role and status keep their defaults and stay protected by the rules of
-- 20261018120000_harden_profiles_security.sql.
--
-- Existing accounts above the limit are not changed: they keep working, only
-- new ones are refused.
create or replace function public.enforce_accounts_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('lock_timeout', '5s', true);
  perform pg_advisory_xact_lock(hashtext('profiles_accounts_limit'));

  if (select count(*) from public.profiles) >= 1000 then
    raise exception 'Account limit reached (max 1000)' using errcode = 'LP002';
  end if;

  return new;
end;
$$;

-- Only the trigger runs it: no API role may call it directly.
revoke execute on function public.enforce_accounts_limit() from public, anon, authenticated;

create trigger profiles_enforce_accounts_limit
  before insert on public.profiles
  for each row execute function public.enforce_accounts_limit();
