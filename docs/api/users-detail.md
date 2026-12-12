# `GET /api/users/:id`

Returns the details of one user, for the admin user drawer. Admins only. Called by the user detail drawer of the admin home.

> **Applied.** The migration [`20261209120000_add_get_user.sql`](../../supabase/migrations/20261209120000_add_get_user.sql) is applied to the Supabase project since 2026-12-08, with `supabase db push` approved by the project owner. Before that the endpoint answered `500` to an admin.

|            |                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------- |
| **Method** | `GET`                                                                                    |
| **Path**   | `/api/users/:id`                                                                         |
| **Source** | [`api/users/_routes/detail.ts`](../../api/users/_routes/detail.ts)                       |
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

### `200 OK`

Sent with `Cache-Control: no-store`. Any user can be read, whatever their role and status.

| Field             | Type     | Description                     |
| ----------------- | -------- | ------------------------------- |
| `user.id`         | `uuid`   | User id                         |
| `user.first_name` | `string` | `""` when the profile has none  |
| `user.last_name`  | `string` | `""` when the profile has none  |
| `user.email`      | `string` | Email of the Supabase Auth user |
| `user.role`       | `string` | `user` or `admin`               |
| `user.status`     | `string` | `active` or `blocked`           |

```json
{
  "user": {
    "id": "00000000-0000-0000-0000-000000000000",
    "first_name": "Anna",
    "last_name": "Rossi",
    "email": "anna@example.com",
    "role": "user",
    "status": "blocked"
  }
}
```

## Error cases

Errors return JSON shaped `{ "message": string }`, except the `500` responses, which also include `"status": "error"`.

| Status                      | When                                                               | Example body                                                 |
| --------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------ |
| `401 Unauthorized`          | No token                                                           | `{ "message": "Missing or invalid authorization header" }`   |
| `401 Unauthorized`          | Invalid, expired or revoked token                                  | `{ "message": "Session expired or invalid" }`                |
| `403 Forbidden`             | The account of the caller is blocked                               | `{ "message": "Account blocked" }`                           |
| `403 Forbidden`             | Not an admin, or the database function refused the caller          | `{ "message": "Admin access required" }`                     |
| `404 Not Found`             | The id is not a uuid, or no user has it                            | `{ "message": "User not found" }`                            |
| `405 Method Not Allowed`    | Any method other than `GET`, `PUT` and `DELETE`                    | `{ "message": "Method not allowed" }`                        |
| `429 Too Many Requests`     | Supabase rate limit                                                | `{ "message": "Too many requests, please try again later" }` |
| `500 Internal Server Error` | Unexpected server or database error, including a missing migration | `{ "status": "error", "message": "Internal server error" }`  |

## Example

```bash
curl http://localhost:3000/api/users/$USER_ID \
  -H "Authorization: Bearer $TOKEN"
```

## Notes

- **Database function:** `public.get_user(p_user_id)`, called with the caller's JWT. It is `security definer`, because the email is in `auth.users`; the service role key is not used.
- **Checks inside the function:** the caller is an active admin and the session of the token is live in `auth.sessions`; otherwise it returns `null`. The session check is the helper `public.has_live_session()`, added by the same migration and not executable by client roles. This matters because it can be called through PostgREST without this endpoint.
- **Sessions:** as for [`list_users`](users-list.md#notes), a direct call can succeed until the access token expires even after the inactivity timeout.
- **Not checked against the database yet:** the behaviour of the function, including a direct call by a non-admin, and the privileges on `has_live_session`.
- **Performance:** the target is under 1 second. Not measured yet.
- **Feature:** [user detail](../features/user-detail.md).
