# Delete account

Lets a logged-in user permanently delete their own account and personal data, as required by the GDPR. Only the backend exists: the button and the confirmation modal belong to a separate issue ([#78](https://github.com/Alessia-C/Careme/issues/78)).

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| **Status**    | In progress                                          |
| **Issue**     | [#75](https://github.com/Alessia-C/Careme/issues/75) |
| **Users**     | Logged-in user                                       |
| **Pages**     | None yet                                             |
| **Endpoints** | [`DELETE /api/account`](../api/account-delete.md)    |

## Behavior

The feature does not work on the Supabase project yet: its migration is not applied (see Open decisions). The steps below describe the code.

1. A user with role `user` sends `DELETE /api/account`, with no body and no password.
2. The database deletes the user's audit log entries, Supabase Auth user, profile and products, all or nothing.
3. The API answers `204` and clears both session cookies.
4. An admin gets `403 "Admins cannot delete their own account"`, a blocked account gets `403 "Account blocked"`, and nothing is deleted.
5. If the database refuses the deletion, the answer is `403 "Account cannot be deleted"`. On this and every other failure the cookies are kept, so the user is still logged in.

Loading, empty and error states of the page are not defined here. All error messages are listed in the [endpoint doc](../api/account-delete.md#error-cases).

For the page (not built yet):

- the two `403` cases, admin and blocked account, have to be told apart;
- a retry after a successful deletion whose response was lost gets `401`.

## Business rules

- A user can delete only their own account: the id comes from the JWT, never from the request.
- Only an `active` account with role `user` can be deleted this way. The issue calls it "owner-role": it is the `user` role.
- An admin cannot delete their own account. An admin also cannot change their own role, so they cannot turn themselves into a `user` first ([`20261021054338_block_admin_self_privilege_change.sql`](../../supabase/migrations/20261021054338_block_admin_self_privilege_change.sql)).
- A blocked account cannot delete itself. An admin path is planned in [#83](https://github.com/Alessia-C/Careme/issues/83) and does not exist yet.
- The deletion is permanent: no soft delete, no recovery.
- No password is asked. The confirmation step is left to the page.

## Data

The migration [`20261128100000_add_delete_own_account.sql`](../../supabase/migrations/20261128100000_add_delete_own_account.sql) (**not applied yet**) adds the function `public.delete_own_account()`, which deletes in one transaction:

| Data                     | How                                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.audit_log_entries` | Explicitly, since it has no foreign key to the user: rows whose payload has the user id in `actor_id` or `traits.user_id` (never matched by email) |
| `auth.users`             | Explicitly, the caller's row                                                                                                                       |
| `profiles`               | `on delete cascade` from `auth.users` ([migration](../../supabase/migrations/20260926093507_create_profiles.sql))                                  |
| `products`               | `on delete cascade` from `profiles` ([migration](../../supabase/migrations/20260926094137_create_products.sql))                                    |

The audit log filter covers both the entries made by the user and those made about them by someone else. It relies on the expected shape of the payload and has **not been verified** on the real project: `auth.audit_log_entries` had no rows on 2026-11-28, possibly because writing audit logs to the database is disabled in the project (not confirmed). Check the filter again once the table receives rows.

**Not deleted by this code:**

- Supabase logs, including those shown in the dashboard;
- Vercel logs;
- backups, if any;
- data held by the email provider;
- data in Sentry;
- audit log entries that do not carry the user id in one of the two fields above.

It is **not verified** whether other tables of the Supabase `auth` schema keep data of the user without a cascade. Their foreign keys are managed by Supabase and are not part of this repository.

## Security and access

- The API checks first: `withAuth` verifies the session and refuses a blocked account, then the endpoint lets only the role `user` go on. The role is read from `profiles`, never from the request.
- The database checks again: `delete_own_account()` deletes only if the caller's profile is `active` with role `user` and the session of the token is still live in `auth.sessions`, so a token revoked by a logout or a password change cannot delete the account through PostgREST either. It is `security definer` (RLS is bypassed inside it), has an empty `search_path`, takes no parameter and can be executed by `authenticated` only, not by `anon`.
- The service role key is not used.
- No delete policy is added on `profiles`: the function is the only way a user can delete their own profile. The migration does not change RLS, the helpers, `handle_new_user` or the privilege triggers.
- The cookies are `SameSite=Strict` (CSRF defence).
- After the deletion the API refuses the user's old access tokens with `401`, because `withAuth` verifies them with Supabase.

### Known limits

- The function can be called directly through PostgREST with the user's JWT, without the API. Its own checks still apply.
- Since no password is asked, whoever holds a valid session of a user can delete that account.
- The application has no rate limit on this endpoint.

## Tests

- Unit tests: [`api/account/_routes/remove.test.ts`](../../api/account/_routes/remove.test.ts) (Supabase is faked)
- Wiring over HTTP: [`api/account/_app.test.ts`](../../api/account/_app.test.ts)
- Database function: no automated test
- E2E tests: None (no UI yet)
- Manual checks against the Supabase project: none run yet (see Open decisions)

## Open decisions

- **Apply the migration** with `supabase db push`, which needs explicit approval (project owner). The Supabase project is shared by local dev, previews and production. Until then the endpoint answers `500` to a user with role `user`.
- **Verify on the real project**, none done yet:
  - the migration applies (a read-only query on 2026-11-28 showed the privileges on `auth.users`, `auth.audit_log_entries` and `auth.sessions`, and that RLS does not block the `postgres` role);
  - a token of a revoked session is refused when the function is called directly;
  - a deletion removes the Auth user, profile and products, and the user can no longer log in;
  - the audit log filter matches the real payload;
  - no other `auth` table keeps data of the deleted user;
  - the response time stays under 5 seconds (issue requirement).
- **Data outside the database** (logs, backups, email provider, Sentry): how long it is kept, and whether that satisfies the GDPR requirement "users can delete all personal data", is not recorded (project owner).
- **Blocked accounts** have no way to be deleted until [#83](https://github.com/Alessia-C/Careme/issues/83) is built.
- **Page:** button, confirmation modal, messages and redirect are defined in [#78](https://github.com/Alessia-C/Careme/issues/78), not built.

## Changelog

| Date       | Change                 | PR  |
| ---------- | ---------------------- | --- |
| 2026-11-28 | Initial implementation | TBD |
