-- created_at records when the profile was created, so no signed-in caller,
-- admins included, may rewrite it. RLS cannot restrict single columns, hence
-- a trigger. Kept apart from prevent_privilege_change: that one is about
-- role/status and has different rules for admins.
create function public.prevent_created_at_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- auth.uid() is null for the service role and the SQL editor, so trusted
  -- back-office corrections still work.
  if auth.uid() is not null
    and new.created_at is distinct from old.created_at
  then
    raise exception 'created_at cannot be changed';
  end if;
  return new;
end;
$$;

create trigger profiles_prevent_created_at_change
  before update on public.profiles
  for each row execute function public.prevent_created_at_change();
