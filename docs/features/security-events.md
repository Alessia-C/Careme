# Security events

An audit log of the sensitive events that `admin_actions` does not cover, so that an attack (guessed passwords, a stolen reset link) can be reconstructed afterwards.

|               |                                                                                                                                                                                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                                                                                                                                                               |
| **Issue**     | [#295](https://github.com/Alessia-C/Careme/issues/295)                                                                                                                                                                                                    |
| **Users**     | Admin (reads the table); every caller of the endpoints below produces rows                                                                                                                                                                                |
| **Pages**     | None                                                                                                                                                                                                                                                      |
| **Endpoints** | [`POST /api/auth/login`](../api/auth-login.md), [`/recover`](../api/auth-recover.md), [`/reset`](../api/auth-reset.md), [`POST /api/account/password`](../api/account-password.md), [`DELETE /api/account`](../api/account-delete.md) (unchanged answers) |

## Behavior

Nothing changes for the user: every endpoint answers as before. Each event adds one row to `security_events`.

| `event_type`               | Written when                               | `user_id`   | Written by                                            |
| -------------------------- | ------------------------------------------ | ----------- | ----------------------------------------------------- |
| `login_failed`             | Login answers `400` for wrong credentials  | Always null | API, service role                                     |
| `password_reset_requested` | A valid reset request is accepted          | Always null | API, service role                                     |
| `password_reset_completed` | A password is set through the emailed link | The user    | API, service role                                     |
| `password_changed`         | A signed-in user changes their password    | The user    | API, service role                                     |
| `account_deleted_by_user`  | A user deletes their own account           | The user    | `delete_own_account()`, in the deletion's transaction |

Role and status changes are not logged here: blocks and unblocks are already in `admin_actions`.

## Business rules

- A failed login and a reset request have no user on purpose: the log must not say which emails are registered.
- The table holds no email, password, token, cookie or request body: only the type, the user id (when known), the IP and the time.
- The IP is truncated before it is written: `/24` for IPv4 and `/48` for IPv6. It is read from `x-real-ip`, which Vercel sets to the address of the client. A value that is not a single address is stored as null. `account_deleted_by_user` has no IP, because the database only sees the address of the API.
- Rows are deleted every day at 03:30 UTC by a `pg_cron` job: those with no user (`login_failed`, `password_reset_requested`) after 30 days, the others after 90. The events with no user can be produced by anyone and the app has no limit of its own on them, so they are kept for less time to protect the space of the Free plan. Both periods are provisional, to be aligned with the privacy policy ([#297](https://github.com/Alessia-C/Careme/issues/297)).
- A failure to write the log never changes the answer of the endpoint: it is reported to Sentry (context `security-event`). The insert is awaited, because a serverless function can be frozen once it has answered, and it gives up after 3 s. In `reset` and `password` it runs after the sessions are revoked, so a slow log never delays the revocation. The exception is the account deletion: there the log is part of the transaction, so a failure rolls the deletion back.

## Data

`public.security_events`, created by [`20261230100000_add_security_events.sql`](../../supabase/migrations/20261230100000_add_security_events.sql): `id`, `event_type` (check on the five values above), `user_id` (nullable, no foreign key, so a row outlives the account), `ip`, `created_at`. Index on `created_at`. The same migration redefines `delete_own_account()` (same checks as [`20261128100000_add_delete_own_account.sql`](../../supabase/migrations/20261128100000_add_delete_own_account.sql), plus the insert) and adds `purge_security_events()`. [`20261230110000_shorten_anonymous_security_events_retention.sql`](../../supabase/migrations/20261230110000_shorten_anonymous_security_events_retention.sql) replaces that function with the 30 and 90 day rule.

## Security and access

- RLS is on. Only an active admin can read (`is_admin()`). `anon` and `authenticated` have no write privilege and no write policy: nobody can add, change or remove a row through the API or PostgREST.
- The API writes every event with the service role, through `logSecurityEvent` in [`api/_lib/security-events.ts`](../../api/_lib/security-events.ts) and `createAdminClient()`, also in the endpoints where the user is signed in or known: if the user's own JWT could insert, a write policy would exist and anyone could forge an entry. This is an exception to the rule that limits the service role to the Auth admin calls: it can only insert into this table, with three fixed columns, a closed list of types and a 3 s timeout. `login`, `recover` and `reset` are public endpoints that now load the service role key.
- `purge_security_events()` cannot be executed by `public`, `anon` or `authenticated`: only the scheduled job runs it.
- A blocked user: the log has no effect on access. `profiles` and `products` and their rules are not touched.
- Known limit: the data of a deleted user stays in the log until the purge (the user id and a truncated IP). Complete deletion of personal data is decided in [#299](https://github.com/Alessia-C/Careme/issues/299).

## Tests

- Unit tests: [`api/_lib/security-events.test.ts`](../../api/_lib/security-events.test.ts), [`api/_lib/supabase.test.ts`](../../api/_lib/supabase.test.ts), and the `security log` blocks of [`login`](../../api/auth/_routes/login.test.ts), [`recover`](../../api/auth/_routes/recover.test.ts), [`reset`](../../api/auth/_routes/reset.test.ts) and [`password`](../../api/account/_routes/password.test.ts).
- Migration text (RLS, privileges, retention, `delete_own_account` checks): [`shared/security-events.test.ts`](../../shared/security-events.test.ts). It reads the SQL file: it does not run it on a database.
- RLS is **not** tested against a database: the repository has no database test setup, and the only shared Supabase project must not be used for tests. The check below is manual and should be repeated after any migration that touches `security_events`. In the SQL Editor, replace `<user-id>` with the id of a user with role `user` (a signed-in user must see no row and must not be able to write):

  ```sql
  begin;
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"<user-id>","role":"authenticated"}', true);

  select count(*) from public.security_events;  -- expected: 0, even if the table has rows
  insert into public.security_events (event_type) values ('login_failed');  -- expected: permission denied
  update public.security_events set ip = null;  -- expected: permission denied
  delete from public.security_events;  -- expected: permission denied
  rollback;
  ```

  Run each statement on its own if the editor stops at the first error. Repeat the `select` with the id of an active admin: it must return the rows. Run on the shared Supabase project on 2026-12-30: a user with role `user` saw no row and got `permission denied` on insert, update and delete, and an active admin saw the rows.

- E2E tests: None.

## Open decisions

- Retention (30 and 90 days) and what is stored: to be confirmed with the privacy policy ([#297](https://github.com/Alessia-C/Careme/issues/297)).
- Not decided yet: a limit on the number of events with no user (deduplication or a daily cap), and a limit on the reports to Sentry when the log cannot be written (security audit M1 and M2).
- The migration must be applied on the shared Supabase project before the code is deployed, and `pg_cron` must be available there.

## Changelog

| Date       | Change                 | PR  |
| ---------- | ---------------------- | --- |
| 2026-12-30 | Initial implementation | TBD |
