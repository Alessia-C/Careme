# User delete

Lets an admin permanently delete the account of another user and their data.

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
- An admin can delete another admin.
- The deletion is permanent.

## Data

- `auth.users`: the row is deleted by the `delete_user` function ([migration](../../supabase/migrations/20261208120000_add_delete_user.sql)).
- `profiles` and `products`: deleted through `on delete cascade`.
- `auth.audit_log_entries`: the entries made by or about the user are deleted.

## Security and access

- Only an active admin with a live session. The API checks the role, and the database function checks it again.
- A `blocked` caller is refused with `403`.
- `anon` cannot execute the function.
- Known limit: which admin deleted a user, and when, is not recorded. The audit log entries of a deleted admin go with them.

## Tests

- Unit tests: [`api/users/_routes/remove.test.ts`](../../api/users/_routes/remove.test.ts), [`api/users/_app.test.ts`](../../api/users/_app.test.ts)
- E2E tests: None

## Open decisions

- The migration is not applied yet. Not checked against the real project: the deletion, the cascade on the products and the target of a response under 1 second.

## Changelog

| Date       | Change                 | PR      |
| ---------- | ---------------------- | ------- |
| 2026-12-08 | Initial implementation | Pending |
