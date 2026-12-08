-- 1. Signed-in users, admins included, can no longer take the admin role away
--    from anyone. Without this, an admin could demote another admin straight on
--    PostgREST and then delete them, although admins can only be blocked.
--    Demotions stay possible from the SQL editor and with the service role.
--    Promoting a user to admin is still allowed: POST /api/users does it.
-- 2. Removes the privileges on the identity sequence of admin_actions: the
--    revoke on the table does not reach it. Rows are written only by security
--    definer functions, which run as the owner.
--
-- Replaces the function from 20261021054338, keeping its checks; the trigger
-- profiles_prevent_privilege_change already points to it by name.
create or replace function public.prevent_privilege_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- auth.uid() is null for the service role and the SQL editor, so trusted
  -- back-office changes (e.g. promoting the first admin) still work.
  if auth.uid() is not null
    and (new.role is distinct from old.role or new.status is distinct from old.status)
  then
    -- Checked first so non-admins keep getting this message.
    if not public.is_admin() then
      raise exception 'Only admins can change role or status';
    end if;

    if auth.uid() = old.id then
      raise exception 'Admins cannot change their own role or status';
    end if;

    if old.role = 'admin' and new.role is distinct from old.role then
      raise exception 'The admin role cannot be removed';
    end if;
  end if;
  return new;
end;
$$;

revoke all on sequence public.admin_actions_id_seq from anon, authenticated;
