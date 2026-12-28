-- Maximum of 50 products per user (#288), mirroring PRODUCTS_MAX_PER_USER in
-- shared/products.ts. The API already answers 409 before inserting; this
-- trigger is the last line of defense for any other writer (PostgREST with a
-- user JWT) and closes the race between two simultaneous inserts.
--
-- The advisory lock serializes the inserts of the same user until the end of
-- the transaction, so two requests at 49 products cannot both pass the count.
-- It is per user: the inserts of different users never wait for each other.
-- Products with status 'finished' count too.
--
-- The error has its own SQLSTATE (LP001, PRODUCT_LIMIT_ERROR_CODE in
-- shared/products.ts), so the API can tell it from any other failure.
--
-- SECURITY INVOKER: with RLS the caller sees only their own rows. The count is
-- filtered by new.user_id; the insert policy rejects a user_id that is not the
-- caller, but only AFTER this BEFORE trigger has run. So a signed-in user who
-- inserts a row for someone else takes that user's lock for the length of the
-- statement and counts 0 rows (RLS hides them): nothing leaks, the insert is
-- then refused. Accepted on purpose; the API takes user_id from the token.
-- The lock closes the race only in READ COMMITTED, the default of PostgREST:
-- in REPEATABLE READ or SERIALIZABLE the snapshot is taken before the lock.
-- Does not touch profiles, RLS or the privilege triggers.
--
-- Existing users above the limit are not changed: they cannot add more until
-- they are under it.
create or replace function public.enforce_products_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));

  if (
    select count(*) from public.products where user_id = new.user_id
  ) >= 50 then
    raise exception 'Product limit reached (max 50)' using errcode = 'LP001';
  end if;

  return new;
end;
$$;

create trigger products_enforce_limit
  before insert on public.products
  for each row execute function public.enforce_products_limit();
