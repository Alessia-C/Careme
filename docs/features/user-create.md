# User creation

Lets an admin create an account by hand, for onboarding or testing, choosing its role and status.

|               |                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                             |
| **Issue**     | [#81](https://github.com/Alessia-C/Careme/issues/81) (API), [#86](https://github.com/Alessia-C/Careme/issues/86) (page) |
| **Users**     | Admin                                                                                                                   |
| **Pages**     | Admin home (`/`, role `admin`): "Create User" drawer                                                                    |
| **Endpoints** | [`POST /api/users`](../api/users-create.md)                                                                             |

## Behavior

This is the creation by an admin. A person who registers by themselves uses [signup](signup.md), which is a different flow.

1. On the admin home, "Add" (accessible name "Add user") opens the "Create User" drawer with first name, last name, email, role (User or Admin, default User) and status (Active or Blocked, default Active). The admin sends them.
2. The account is created with its email already confirmed and without a password.
3. An `active` user receives the password recovery email and sets a password from its link (see [password recovery](password-recovery.md)). A `blocked` user receives nothing.
4. The answer says whether the email was sent. If it was not, the account stays and the user can ask for the link from "Forgot password?".
5. An email that already has an account is refused with "Email already registered". The drawer stays open, keeps what was typed and shows this in the feedback box under the fields, not under the email field.
6. On success the drawer closes, the users list is asked again and a message tells the admin the user was created, and goes away by itself after a few seconds. It also says whether the email to set the password was sent: for a blocked user it says nothing about the email, and when it was not sent it explains that the user can ask for a new link with "Forgot password?". That message does not go away by itself, because the admin may have to act on it: it has a close button. The list is sorted by creation date, newest first, so the new user is the first one of the first page; the admin sees them there when the page is the first one.
7. Empty or invalid fields show their error next to the field, and the button stays disabled until the form is valid. Any other failure shows a generic message and the admin can retry. A `403` ends the session, like in the list.
8. Closing the drawer with typed text asks before discarding it (Cancel, X, Esc, backdrop).

## Business rules

- All five fields are required. The form checks them with the same rules as the API; the API decides.
- The "Email already registered" answer is shown because only an active admin can reach it, and an admin already sees every email in the users list. If this endpoint ever opens to other roles, show a generic message instead (signup does, on purpose).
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

- Unit tests, API: [`api/users/_routes/create.test.ts`](../../api/users/_routes/create.test.ts), [`api/users/_app.test.ts`](../../api/users/_app.test.ts), [`api/_lib/supabase.test.ts`](../../api/_lib/supabase.test.ts)
- Unit tests, frontend: [`usersApi.test.ts`](../../src/lib/users/usersApi.test.ts), [`userForm.test.ts`](../../src/lib/users/userForm.test.ts), [`AddUserDrawer.test.tsx`](../../src/pages/AdminHomePage/components/AddUserDrawer/AddUserDrawer.test.tsx), [`AdminHomePage.test.tsx`](../../src/pages/AdminHomePage/AdminHomePage.test.tsx)
- E2E tests: [`e2e/users-admin.spec.ts`](../../e2e/users-admin.spec.ts) (mocked API: the email is not really sent)

## Open decisions

- Not checked against the real project yet: creation without a password, delivery of the email and the target of a response under 1 second.

## Changelog

See also [Account limit](account-limit.md): over 1,000 accounts the creation answers `409` (#304).

| Date       | Change                                 | PR      |
| ---------- | -------------------------------------- | ------- |
| 2026-12-08 | Initial implementation                 | Pending |
| 2026-12-10 | "Create User" drawer on the admin home | Pending |
