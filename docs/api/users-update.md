# `PUT /api/users/:id`

Updates the names and the status of a user, to block or unblock an account. Admins only. Called by the update form of the user detail drawer.

|            |                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------- |
| **Method** | `PUT`                                                                                    |
| **Path**   | `/api/users/:id`                                                                         |
| **Source** | [`api/users/_routes/update.ts`](../../api/users/_routes/update.ts)                       |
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
| `Content-Type`  | Yes      | `application/json`                                             |

## Request body

`Content-Type: application/json`, at most 1 KB. All three fields are required.

| Field        | Type     | Required | Constraints               | Description                         |
| ------------ | -------- | -------- | ------------------------- | ----------------------------------- |
| `first_name` | `string` | Yes      | 1–50 chars after trimming | First name                          |
| `last_name`  | `string` | Yes      | 1–50 chars after trimming | Last name                           |
| `status`     | `string` | Yes      | `active` or `blocked`     | `blocked` blocks, `active` unblocks |

Any other field, including `email` and `role`, is refused with `400`.

```json
{
  "first_name": "Anna",
  "last_name": "Rossi",
  "status": "blocked"
}
```

## Response

### `200 OK`

Sent with `Cache-Control: no-store`. The email is not returned.

| Field             | Type     | Description           |
| ----------------- | -------- | --------------------- |
| `user.id`         | `uuid`   | Id of the user        |
| `user.first_name` | `string` | As saved              |
| `user.last_name`  | `string` | As saved              |
| `user.role`       | `string` | `user` or `admin`     |
| `user.status`     | `string` | `active` or `blocked` |

```json
{
  "user": {
    "id": "00000000-0000-0000-0000-000000000000",
    "first_name": "Anna",
    "last_name": "Rossi",
    "role": "user",
    "status": "blocked"
  }
}
```

## Error cases

Errors return JSON shaped `{ "message": string }`, except the `500` responses, which also include `"status": "error"`.

| Status                       | When                                                                        | Example body                                                                                        |
| ---------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `400 Bad Request`            | Missing or invalid body                                                     | `{ "message": "Missing or invalid request body" }`                                                  |
| `400 Bad Request`            | A field other than the three accepted                                       | `{ "message": "Only first_name, last_name and status can be updated" }`                             |
| `400 Bad Request`            | Invalid first or last name                                                  | `{ "message": "First name is required (max 50 characters)" }`                                       |
| `400 Bad Request`            | Invalid status                                                              | `{ "message": "Status must be active or blocked" }`                                                 |
| `401 Unauthorized`           | No token                                                                    | `{ "message": "Missing or invalid authorization header" }`                                          |
| `401 Unauthorized`           | Invalid, expired or revoked token                                           | `{ "message": "Session expired or invalid" }`                                                       |
| `403 Forbidden`              | The account of the caller is blocked                                        | `{ "message": "Account blocked" }`                                                                  |
| `403 Forbidden`              | Not an admin                                                                | `{ "message": "Admin access required" }`                                                            |
| `403 Forbidden`              | An admin blocking their own account                                         | `{ "message": "You cannot block your own account" }`                                                |
| `404 Not Found`              | The id is not a uuid, or no user has it                                     | `{ "message": "User not found" }`                                                                   |
| `405 Method Not Allowed`     | Any method but `GET`, `PUT`, `DELETE`                                       | `{ "message": "Method not allowed" }`                                                               |
| `415 Unsupported Media Type` | The body is not JSON                                                        | `{ "message": "Content-Type must be application/json" }`                                            |
| `429 Too Many Requests`      | Supabase rate limit                                                         | `{ "message": "Too many requests, please try again later" }`                                        |
| `500 Internal Server Error`  | Missing env var, or unexpected Supabase error                               | `{ "status": "error", "message": "Internal server error" }`                                         |
| `500 Internal Server Error`  | The profile was saved but the Auth ban could not be updated. Sent to Sentry | `{ "message": "The status was saved but the account ban could not be updated. Please try again." }` |

## Example

This changes real data: there is a single Supabase project, shared with production.

```bash
curl -X PUT http://localhost:3000/api/users/$USER_ID \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Anna","last_name":"Rossi","status":"blocked"}'
```

## Notes

- **Checks:** the API checks the role, and the profile update runs with the admin's JWT, so RLS and `prevent_privilege_change` check the caller again. Only after it succeeds, the service role bans or unbans the user on Supabase Auth (`createAdminClient().banUser` / `unbanUser`, which send only `ban_duration`).
- **Blocking:** `blocked` bans the user on Supabase Auth, `active` lifts the ban (`ban_duration: 'none'`). The ban lasts one year (`8760h`). After it expires, Supabase no longer refuses the login and the refresh by itself, but `profiles.status` stays `blocked`, so `withAuth`, the login and refresh checks of the profile and RLS keep refusing the user. Blocking again (or saving the user as `blocked`) renews the ban. A banned user cannot log in (`403`) or refresh (`403`, cookies cleared), and Supabase refuses their access token on the next `withAuth` check. Their sessions are not revoked one by one: the Auth admin API can only sign out with the user's own JWT, which the admin does not have. Tokens that have not expired work again if the user is unblocked.
- **Partial failure:** `profiles.status` is the source of truth and is written first. If the ban call fails, the status stays saved, the error goes to Sentry (user id and error code only) and the answer is `500` asking to try again. The ban is synced on every save, not only when the status changes, so the retry reaches Auth. Both calls are idempotent.
- **Other admins:** an admin can block another admin. Two admins blocking each other at the same moment could leave no active admin.
- **Auth metadata:** only `profiles` is written. The names kept in the Supabase Auth user metadata (the ones given at signup or creation) do not change; the app reads the names from `profiles`.
- **Concurrent saves:** `status` is always sent, so an admin saving only a name with an old value can undo a block or unblock made meanwhile by another admin, or overwrite names the user has just changed.
- **History:** a change of `status` adds a `block` or `unblock` row to `admin_actions`, through a trigger. Changes of names are not recorded.
- **Checked manually** on 2026-12-08, through Swagger UI under `vercel dev`: the update of the names by an admin is saved in `profiles`.
- **Not checked yet against the real database:** blocking and unblocking, the refusal of the blocked user, and the refused callers (non-admin, own account, direct PostgREST calls).
- **Performance:** the target is under 1 second. Not measured yet; the endpoint makes one write besides the checks of `withAuth`.
- **Feature:** [user update](../features/user-update.md).
