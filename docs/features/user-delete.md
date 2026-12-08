# User delete

Lets an admin permanently delete the account of a user and their data.

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| **Status**    | In progress                                          |
| **Issue**     | [#83](https://github.com/Alessia-C/Careme/issues/83) |
| **Users**     | Admin                                                |
| **Pages**     | None yet                                             |
| **Endpoints** | [`DELETE /api/users/:id`](../api/users-delete.md)    |

## Behavior

There is no page yet: the admin calls the endpoint.

1. The admin sends the id of a user.
2. The account is deleted and the answer is empty. An unknown id is answered with "User not found".
3. The deleted user is refused from their next request.

## Business rules

- An admin cannot delete their own account.
- Admin accounts cannot be deleted, only blocked.
- The deletion is permanent.

## Data

- `auth.users`: the row is deleted by the `delete_user` function ([migration](../../supabase/migrations/20261208120000_add_delete_user.sql)).
- `profiles` and `products`: deleted through `on delete cascade`.
- `auth.audit_log_entries`: the entries made by or about the user are deleted.
- `admin_actions`: a row records which admin deleted which id, and when. Blocks and unblocks are recorded there too, by a trigger on `profiles.status`. It holds ids only and is kept after the accounts are gone.

## Security and access

- Only an active admin with a live session. The API checks the role, and the database function checks it again.
- A `blocked` caller is refused with `403`.
- `anon` cannot execute the function.
- `admin_actions` is readable only by active admins. Signed-in users cannot write to it.
- Signed-in users cannot remove the `admin` role, so an admin cannot be demoted and then deleted ([`20261208130000_prevent_admin_demotion.sql`](../../supabase/migrations/20261208130000_prevent_admin_demotion.sql)).
- Known limit: changes made with the service role or the SQL editor are not recorded.

## Tests

- Unit tests: [`api/users/_routes/remove.test.ts`](../../api/users/_routes/remove.test.ts), [`api/users/_app.test.ts`](../../api/users/_app.test.ts)
- E2E tests: None

## Open decisions

- Both migrations were applied to the production project on 2026-12-08 and tested manually by the project owner. Not confirmed separately: the refusal of a demotion, the privileges on the sequence of `admin_actions`, the cascade on the products, the rows of `admin_actions`, direct database calls and the target of a response under 1 second.

## Changelog

| Date       | Change                 | PR      |
| ---------- | ---------------------- | ------- |
| 2026-12-08 | Initial implementation | Pending |
