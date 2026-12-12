# `DELETE /api/users/:id`

Permanently deletes the account of a user with role `user` and their data. Admins only; admin accounts can be blocked, not deleted. The "Delete" button of the user detail drawer calls it ([User delete](../features/user-delete.md)).

|            |                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------- |
| **Method** | `DELETE`                                                                                 |
| **Path**   | `/api/users/:id`                                                                         |
| **Source** | [`api/users/_routes/remove.ts`](../../api/users/_routes/remove.ts)                       |
| **Auth**   | Supabase user JWT (`Authorization: Bearer <access_token>` or session cookie), admin only |
| **Status** | Experimental                                                                             |

## Parameters

### Path parameters

| Name | Type   | Required | Description    |
| ---- | ------ | -------- | -------------- |
| `id` | `uuid` | Yes      | Id of the user |

### Query parameters

None

### Headers

| Name            | Required | Description                                                    |
| --------------- | -------- | -------------------------------------------------------------- |
| `Authorization` | No       | `Bearer <access_token>`. Without it the session cookie is used |

## Request body

None

## Response

### `204 No Content`

Empty body, sent with `Cache-Control: no-store`.

## Error cases

Errors return JSON shaped `{ "message": string }`, except the `500` responses, which also include `"status": "error"`.

| Status                      | When                                             | Example body                                                 |
| --------------------------- | ------------------------------------------------ | ------------------------------------------------------------ |
| `401 Unauthorized`          | No token                                         | `{ "message": "Missing or invalid authorization header" }`   |
| `401 Unauthorized`          | Invalid, expired or revoked token                | `{ "message": "Session expired or invalid" }`                |
| `403 Forbidden`             | The account of the caller is blocked             | `{ "message": "Account blocked" }`                           |
| `403 Forbidden`             | Not an admin                                     | `{ "message": "Admin access required" }`                     |
| `403 Forbidden`             | An admin deleting their own account              | `{ "message": "You cannot delete your own account" }`        |
| `403 Forbidden`             | The target is an admin                           | `{ "message": "Admin accounts cannot be deleted" }`          |
| `403 Forbidden`             | The database refuses the caller after the checks | `{ "message": "User cannot be deleted" }`                    |
| `404 Not Found`             | The id is not a uuid, or no user has it          | `{ "message": "User not found" }`                            |
| `405 Method Not Allowed`    | Any method but `GET`, `PUT` and `DELETE`         | `{ "message": "Method not allowed" }`                        |
| `429 Too Many Requests`     | Supabase rate limit                              | `{ "message": "Too many requests, please try again later" }` |
| `500 Internal Server Error` | Missing env var, or unexpected Supabase error    | `{ "status": "error", "message": "Internal server error" }`  |

## Example

This permanently deletes real data: there is a single Supabase project, shared with production. Use a test account.

```bash
curl -X DELETE http://localhost:3000/api/users/$USER_ID \
  -H "Authorization: Bearer $TOKEN"
```

## Notes

- **Migration:** [`20261208120000_add_delete_user.sql`](../../supabase/migrations/20261208120000_add_delete_user.sql) was applied to the production project on 2026-12-08 with `supabase db push`, approved by the project owner.
- **Checks:** the API checks the role of the caller and of the target. The `delete_user` database function, called with the admin's JWT (never the service role), requires an active admin with a live session and a target with role `user`.
- **Deleted data:** the Auth user, the profile and the products (through `on delete cascade`) and the Auth audit log entries made by or about the user, in one transaction. It cannot be undone.
- **Admin accounts:** they cannot be deleted through this endpoint or the function. Signed-in users cannot remove the `admin` role either ([`20261208130000_prevent_admin_demotion.sql`](../../supabase/migrations/20261208130000_prevent_admin_demotion.sql), applied to the production project on 2026-12-08 and tested manually by the project owner). The SQL editor and the service role can still do both.
- **Sessions:** the tokens of the deleted user are refused from the next request.
- **History:** each deletion adds a row to `admin_actions` (admin id, user id, `delete`, date) in the same transaction. No endpoint reads it yet.
- **Checked manually** on 2026-12-08 by the project owner, after the migration.
- **Not confirmed separately:** the refusal of a demotion, the privileges on the sequence of `admin_actions`, the cascade on the products, the rows of `admin_actions` and the direct calls to the database without the API (`delete_user` and writes on `admin_actions`).
- **Performance:** the target is under 1 second. No measurement is recorded.
- **Feature:** [user delete](../features/user-delete.md).
