# Delete account

Lets a logged-in user permanently delete their own account and personal data, as required by the GDPR. The flow starts from the danger zone of the [profile drawer](profile.md) and asks for a confirmation.

|               |                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                                 |
| **Issue**     | [#75](https://github.com/Alessia-C/Careme/issues/75) (backend), [#78](https://github.com/Alessia-C/Careme/issues/78) (page) |
| **Users**     | Logged-in user                                                                                                              |
| **Pages**     | Profile drawer, `/login`                                                                                                    |
| **Endpoints** | [`DELETE /api/account`](../api/account-delete.md)                                                                           |

## Behavior

The migration is applied to the production Supabase project (2026-11-29). The steps below describe the behavior.

1. A user with role `user` sends `DELETE /api/account`, with no body and no password.
2. The database deletes the user's audit log entries, Supabase Auth user, profile and products, all or nothing.
3. The API answers `204` and clears both session cookies.
4. An admin gets `403 "Admins cannot delete their own account"`, a blocked account gets `403 "Account blocked"`, and nothing is deleted.
5. If the database refuses the deletion, the answer is `403 "Account cannot be deleted"`. On this and every other failure the cookies are kept, so the user is still logged in.

### In the app

1. In the profile drawer, "Delete Account" is enabled for a `user`. For an admin it is `aria-disabled`, with "Admin accounts cannot be self-deleted." under it. It is also `aria-disabled` while a form of the profile is open, described by "Save or cancel your changes to delete your account.". It stays reachable with the keyboard and does nothing when pressed.
2. It opens the "Delete account" modal, which says the action cannot be undone. No password is asked. "Cancel" and Esc close it and nothing is sent.
3. "Delete my account" sends the request. Meanwhile the button reads "Deleting…", screen readers are told "Deleting your account…", the modal cannot be closed (not even with repeated Esc), the pending queries are cancelled and the session renewal is paused.
4. On `204` the session and the cached data are dropped and `/login` shows "Your account has been deleted", which closes by itself after 8 seconds or with its button. The other tabs of the browser do the same.
5. On a network error (offline too: the request is never held back to be sent later), a `500`, a `429` or a `403` that refuses the deletion, the modal stays open with "Something went wrong" and "Try again". The user stays signed in, the renewal resumes and the cancelled queries are asked again.
6. A `401`, or a `403 "Account blocked"`, ends the session as an expired one.

The pause and the cancellation cover this tab only. If another tab of the browser renews its session or asks for data between the deletion and the `204`, its `401` can take every tab to `/login` with "Your session expired due to inactivity" instead of the confirmation. The account is deleted all the same. This limit is accepted.

A retry after a successful deletion whose response was lost gets `401`, so `/login` says the session expired instead of confirming the deletion. All error messages of the API are listed in the [endpoint doc](../api/account-delete.md#error-cases).

## Business rules

- A user can delete only their own account: the id comes from the JWT, never from the request.
- Only an `active` account with role `user` can be deleted this way. The issue calls it "owner-role": it is the `user` role.
- An admin cannot delete their own account. An admin also cannot change their own role, so they cannot turn themselves into a `user` first ([`20261021054338_block_admin_self_privilege_change.sql`](../../supabase/migrations/20261021054338_block_admin_self_privilege_change.sql)).
- A blocked account cannot delete itself. An admin can delete it through [User delete](user-delete.md).
- The deletion is permanent: no soft delete, no recovery.
- No password is asked. The confirmation modal is the only step before deleting.

## Data

The migration [`20261128100000_add_delete_own_account.sql`](../../supabase/migrations/20261128100000_add_delete_own_account.sql) (applied on 2026-11-29) adds the function `public.delete_own_account()`, which deletes in one transaction:

| Data                     | How                                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.audit_log_entries` | Explicitly, since it has no foreign key to the user: rows whose payload has the user id in `actor_id` or `traits.user_id` (never matched by email) |
| `auth.users`             | Explicitly, the caller's row                                                                                                                       |
| `profiles`               | `on delete cascade` from `auth.users` ([migration](../../supabase/migrations/20260926093507_create_profiles.sql))                                  |
| `products`               | `on delete cascade` from `profiles` ([migration](../../supabase/migrations/20260926094137_create_products.sql))                                    |

The audit log filter covers both the entries made by the user and those made about them by someone else. It relies on the expected shape of the payload and has **not been verified** against real rows: `auth.audit_log_entries` had no rows on 2026-11-28, possibly because writing audit logs to the database is disabled in the project (not confirmed). Check the filter again once the table receives rows.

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
- The service role key is not used. The deletion is recorded in `security_events` by the function itself, in the same transaction: if the row cannot be written, the account is not deleted. The row has the user id and no IP (the database only sees the address of the API). See [Security events](security-events.md).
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
- Frontend: [`accountApi`](../../src/lib/account/accountApi.test.ts), [`useDeleteAccount`](../../src/hooks/useDeleteAccount/useDeleteAccount.test.tsx), [`DeleteAccountModal`](../../src/routes/AppLayout/components/ProfileDrawer/components/DeleteAccountModal/DeleteAccountModal.test.tsx), [`DangerZoneSection`](../../src/routes/AppLayout/components/ProfileDrawer/components/DangerZoneSection/DangerZoneSection.test.tsx), [`LoginPage`](../../src/pages/LoginPage/LoginPage.test.tsx)
- E2E tests: [`e2e/profile.spec.ts`](../../e2e/profile.spec.ts), with a faked API: confirm, cancel, Escape while deleting, failure and retry
- Manual checks against the production project: run on 2026-11-29 with two test accounts (see Open decisions)

## Open decisions

- **Done on 2026-11-29:** the migration is applied to the production project with `supabase db push`, approved by the project owner, together with `20261125090000_add_profiles_name_checks.sql`.
- **Manual checks on the production project, 2026-11-29, with two test accounts:** an admin and a blocked account are refused and nothing is deleted; a call with the token of a revoked session deletes nothing; the deletion removes the Auth user, profile and products of one account and leaves the other intact; the deleted user can no longer log in; the response is within 5 seconds.
- **Still open:**
  - the audit log filter matches the real payload (the table had no rows);
  - no other `auth` table keeps data of the deleted user (not checked).
- **Data outside the database** (logs, backups, email provider, Sentry): how long it is kept, and whether that satisfies the GDPR requirement "users can delete all personal data", is not recorded (project owner).
- **Blocked accounts** have no way to be deleted until [#83](https://github.com/Alessia-C/Careme/issues/83) is built.
- **Page not tried against the real API:** its tests fake the endpoint.

## Changelog

| Date       | Change                                           | PR   |
| ---------- | ------------------------------------------------ | ---- |
| 2026-11-28 | Initial implementation                           | TBD  |
| 2026-12-04 | Page flow (#78)                                  | TBD  |
| 2026-12-19 | The button is `aria-disabled` and not `disabled` | #279 |
