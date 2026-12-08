# User creation

Lets an admin create an account by hand, for onboarding or testing, choosing its role and status.

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| **Status**    | In progress                                          |
| **Issue**     | [#81](https://github.com/Alessia-C/Careme/issues/81) |
| **Users**     | Admin                                                |
| **Pages**     | None yet                                             |
| **Endpoints** | [`POST /api/users`](../api/users-create.md)          |

## Behavior

There is no page yet: the admin calls the endpoint.

1. The admin sends first name, last name, email, role and status.
2. The account is created with its email already confirmed and without a password.
3. An `active` user receives the password recovery email and sets a password from its link (see [password recovery](password-recovery.md)). A `blocked` user receives nothing.
4. The answer says whether the email was sent. If it was not, the account stays and the user can ask for the link from "Forgot password?".
5. An email that already has an account is refused with "Email already registered".

## Business rules

- All five fields are required.
- No temporary password exists at any point.
- The email text is the standard password reset one: it cannot be changed without a custom SMTP.
- If the role and status cannot be saved, the new account is deleted.

## Data

- Supabase Auth user: email and the two names in the metadata.
- `profiles`: the row is created by `handle_new_user` with the default role and status, then `role` (`user | admin`) and `status` (`active | blocked`) are updated ([migration](../../supabase/migrations/20260926093507_create_profiles.sql)).

## Security and access

- Only an active admin. The API checks the role, and the update of `role` and `status` runs with the admin's JWT, so RLS and `prevent_privilege_change` check it again.
- The service role is used only to create and delete the Auth user.
- A `blocked` caller is refused with `403`.
- Known limit: if the save fails and the deletion fails twice, an `active` account with role `user` remains, even if `blocked` was asked. Sentry receives its id. If the function is stopped between the creation and the save, the same account remains and **no report is sent**.

## Tests

- Unit tests: [`api/users/_routes/create.test.ts`](../../api/users/_routes/create.test.ts), [`api/users/_app.test.ts`](../../api/users/_app.test.ts), [`api/_lib/supabase.test.ts`](../../api/_lib/supabase.test.ts)
- E2E tests: None

## Open decisions

- Not checked against the real project yet: creation without a password, delivery of the email and the target of a response under 1 second.

## Changelog

| Date       | Change                 | PR      |
| ---------- | ---------------------- | ------- |
| 2026-12-08 | Initial implementation | Pending |
