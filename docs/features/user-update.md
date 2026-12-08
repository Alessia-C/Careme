# User update

Lets an admin correct the names of a user and block or unblock the account.

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| **Status**    | In progress                                          |
| **Issue**     | [#82](https://github.com/Alessia-C/Careme/issues/82) |
| **Users**     | Admin                                                |
| **Pages**     | None yet                                             |
| **Endpoints** | [`PUT /api/users/:id`](../api/users-update.md)       |

## Behavior

There is no page yet: the admin calls the endpoint.

1. The admin sends first name, last name and status for a user id.
2. The saved user is returned. An unknown id is answered with "User not found".
3. A `blocked` user is refused on their next request and on their next login with "Account blocked".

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
- E2E tests: None

## Open decisions

- Whether to prevent the known limits above (for the block between admins, a migration is needed).
- Checked against the real project on 2026-12-08: the update of the names. Not checked yet: blocking and unblocking, and the target of a response under 1 second.

## Changelog

| Date       | Change                 | PR      |
| ---------- | ---------------------- | ------- |
| 2026-12-08 | Initial implementation | Pending |
