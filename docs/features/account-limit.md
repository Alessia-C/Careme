# Account limit

An emergency cap on the number of accounts: a signup flood can fill the free database quota, and then the whole project stops answering. With the cap, the worst case is "signup is closed" and the users who already exist keep working.

|               |                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                 |
| **Issue**     | [#304](https://github.com/Alessia-C/Careme/issues/304)                                                      |
| **Users**     | Anonymous (signup) and admin (user creation)                                                                |
| **Pages**     | `/signup`, no change                                                                                        |
| **Endpoints** | [`POST /api/auth/signup`](../api/auth-signup.md), [`POST /api/users`](../api/users-create.md), both changed |

## Behavior

- The limit is `MAX_ACCOUNTS` (1,000) in [`shared/accounts.ts`](../../shared/accounts.ts). It is an emergency switch, not a user limit: the value must stay far above the real number of users. A low value is not wanted, because a bot could fill the slots and block real users.
- A `BEFORE INSERT` trigger on `public.profiles` counts the rows and refuses the insert at the limit. Auth creates the profile through `handle_new_user`, so signup and admin creation fail together.
- Signup over the limit answers the same `400` `Unable to complete signup` as a duplicate email. The user is not told that signup is closed: a different answer would tell which emails are registered, because a duplicate email never reaches the insert.
- Admin creation over the limit answers `409` `Account limit reached (max 1000)`: the caller is an admin, so the reason is no secret.
- Existing users are not changed. Over the limit they log in and use the app as before.
- Raising, lowering and the manual switch: see the [runbook](../dev/incident-runbook.md#account-cap-and-the-signup-switch).

## Business rules

- Unconfirmed accounts count, because they already have a profile. Their cleanup depends on the custom SMTP decision.
- The API cannot see the trigger's error code: Supabase Auth replaces it with its own generic one (`unexpected_failure`, `Database error saving new user` or `creating new user`), and the API maps that. Any other failure of `handle_new_user` looks the same and gets the same refusal.
- Every refusal is sent to Sentry (context `account-limit`, only the source and the Auth error code), because the generic answer also hides a real failure of `handle_new_user`: an alert on it is the only warning that signup has closed.
- The trigger waits at most 5 seconds for its lock (`lock_timeout`), so a queue of signups fails instead of piling up.
- The value is not meant to go down: lowering it needs a new migration and does not remove the accounts above it.
- A bot can still fill the slots. The cap only limits the damage to signup.

## Data

- Table read: `profiles` (a count of all rows). Nothing is written.
- Migration [`20261231100000_add_profiles_limit_trigger.sql`](../../supabase/migrations/20261231100000_add_profiles_limit_trigger.sql). The advisory lock has a fixed key and serializes the inserts on `profiles` until the end of the transaction, so two signups at 999 accounts cannot both pass. It closes the race only in `READ COMMITTED`, the default.
- The function is `security definer` with an empty `search_path`, because with RLS a caller would count only their own row. It exposes only a count, and no API role can execute it directly.
- `handle_new_user`, RLS and the privilege triggers of `profiles` are not touched: `role` and `status` keep their defaults.

## Security and access

- Signup and creation by an admin answer in the same way for any email once the limit is reached (signup) or reveal only what an admin already sees (creation).
- Nothing changes for `blocked` users or for the roles.
- The service role is used only where it already was.

## Tests

- Unit tests:
  - [`shared/accounts.test.ts`](../../shared/accounts.test.ts): the migration exists, uses `MAX_ACCOUNTS` and `ACCOUNT_LIMIT_ERROR_CODE`, takes the lock, runs before every insert, is `security definer` with an empty `search_path`, and does not touch `handle_new_user`, privilege triggers or policies.
  - [`api/_lib/accounts.test.ts`](../../api/_lib/accounts.test.ts): the Auth error is recognized, others are not; the `409` answer.
  - [`api/auth/_routes/signup.test.ts`](../../api/auth/_routes/signup.test.ts) and [`api/users/_routes/create.test.ts`](../../api/users/_routes/create.test.ts): the answers over the limit.
- E2E tests: none. Filling the shared database to the limit is not an option.
- Not tested: the repository has no test against a real database, so the lock under two simultaneous inserts and the exact text of the Auth error are not checked.

## Open decisions

- Check by hand, after the migration is applied: the exact Auth error over the limit, that `POST /api/users` still works with "User Signups" off, and what signup answers over the limit for an email that is registered but not confirmed (it may still get a `201`, which would tell that the account exists).
- Review the value after a few weeks, with the real number of users.
- The database size check is a manual step in [Monitoring](monitoring.md): Vercel and Supabase offer no free alert on it.

## Changelog

| Date       | Change                                                | PR      |
| ---------- | ----------------------------------------------------- | ------- |
| 2026-12-31 | Cap of 1,000 accounts, trigger and API mapping (#304) | Pending |
