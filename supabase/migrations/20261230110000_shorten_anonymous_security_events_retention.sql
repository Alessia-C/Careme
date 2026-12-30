-- Shorter retention for the security events that have no user (issue #295):
-- a failed login or a reset request can be sent by anyone, with no limit of the
-- app's own, so the table could fill the database of the Free plan. They are
-- kept for 30 days instead of 90; the events with a known user keep 90 days.
--
-- Replaces the function created by 20261230100000_add_security_events.sql: the
-- cron job that calls it, the table and its policies stay as they are.
create or replace function public.purge_security_events()
returns void
language sql
set search_path = ''
as $$
  delete from public.security_events
  where (user_id is null and created_at < now() - interval '30 days')
    or created_at < now() - interval '90 days';
$$;

revoke execute on function public.purge_security_events() from public, anon, authenticated;
