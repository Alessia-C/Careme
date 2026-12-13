# User update

Lets an admin correct the names of a user and block or unblock the account, from the detail drawer of the admin home.

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| **Status**    | In progress                                          |
| **Issue**     | [#82](https://github.com/Alessia-C/Careme/issues/82) |
| **Users**     | Admin                                                |
| **Pages**     | Admin home (`/`, drawer)                             |
| **Endpoints** | [`PUT /api/users/:id`](../api/users-update.md)       |

## Behavior

1. In the [detail drawer](user-detail.md) the admin presses "Update". The drawer, titled "Update User", shows first name, last name and status to change, and the email and the role as read only text, each with the note "This can’t be changed.": the API does not accept them.
2. "Update" sends first name, last name and status for the user. The drawer goes back to the details, with "User updated successfully", and the list asks for its page again.
3. The saved user is returned. An unknown id is answered with "User not found". A `blocked` user is refused on their next request and on their next login with "Account blocked".
4. An error leaves the form as it is: a server error, the rate limit ("Too many attempts"), a user that is gone ("User not found") or an admin who blocks their own account ("Action not allowed").
5. With changes, Cancel, the X, Esc and a navigation ask first ("Unsaved changes"), and a reload shows the native prompt. Without changes they leave at once.

## Business rules

- All three fields are required.
- The email and the role cannot be changed.
- An admin cannot block their own account, but can change their own names.

## Data

- `profiles`: `first_name`, `last_name` and `status` (`active | blocked`) are updated ([migration](../../supabase/migrations/20260926093507_create_profiles.sql)).
- The names in the Supabase Auth user metadata are not updated.

## Security and access

- Only an active admin. The API checks the role, and the update runs with the admin's JWT, so RLS and `prevent_privilege_change` check it again.
- A `blocked` caller is refused with `403`.
- The sessions of a blocked user are not revoked: they are refused while the status is `blocked`.
- Known limit: two admins blocking each other at the same moment could leave no active admin.
- Known limit: every save sends `status`, so a save with an old value can undo a block made meanwhile.
- A block or unblock is recorded in `admin_actions`, see [User delete](user-delete.md).

## Tests

- Unit tests: [`api/users/_routes/update.test.ts`](../../api/users/_routes/update.test.ts), [`api/users/_app.test.ts`](../../api/users/_app.test.ts), [`api/auth/_routes/login.test.ts`](../../api/auth/_routes/login.test.ts)
- Drawer: [`UserDetailDrawer.test.tsx`](../../src/pages/AdminHomePage/components/UserDetailDrawer/UserDetailDrawer.test.tsx), [`userForm.test.ts`](../../src/lib/users/userForm.test.ts), [`usersApi.test.ts`](../../src/lib/users/usersApi.test.ts)
- E2E tests: [`e2e/users-list.spec.ts`](../../e2e/users-list.spec.ts) (update and block), [`e2e/users-admin.spec.ts`](../../e2e/users-admin.spec.ts) (unblock)

## Open decisions

- Whether to prevent the known limits above (for the block between admins, a migration is needed).
- Checked against the real project on 2026-12-08: the update of the names. Not checked yet: blocking and unblocking, and the target of a response under 1 second.

## Changelog

| Date       | Change                           | PR      |
| ---------- | -------------------------------- | ------- |
| 2026-12-08 | Initial implementation           | Pending |
| 2026-12-12 | Update form in the detail drawer | Pending |
