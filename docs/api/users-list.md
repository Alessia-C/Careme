# `GET /api/users`

Returns a page of the registered users except the admin who asks, for the admin list view. Admins only. The admin home calls it, a page at a time.

> **Applied.** The migration [`20261207120000_add_list_users.sql`](../../supabase/migrations/20261207120000_add_list_users.sql) is applied to the Supabase project since 2026-12-07. Before that the endpoint answered `500` to an admin.
> The caller is left out by [`20261212130000_exclude_caller_from_list_users.sql`](../../supabase/migrations/20261212130000_exclude_caller_from_list_users.sql), applied on 2026-12-12.
> The order by creation date comes from [`20261212120000_order_list_users_by_creation.sql`](../../supabase/migrations/20261212120000_order_list_users_by_creation.sql), applied on 2026-12-12.

|            |                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------- |
| **Method** | `GET`                                                                                    |
| **Path**   | `/api/users`                                                                             |
| **Source** | [`api/users/_routes/list.ts`](../../api/users/_routes/list.ts)                           |
| **Auth**   | Supabase user JWT (`Authorization: Bearer <access_token>` or session cookie), admin only |
| **Status** | Experimental                                                                             |

## Parameters

### Path parameters

None

### Query parameters

| Name     | Type      | Required | Default | Description                                                                                                                                                                                       |
| -------- | --------- | -------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `limit`  | `integer` | No       | `10`    | Page size, 1 to 20                                                                                                                                                                                |
| `offset` | `integer` | No       | `0`     | 0 to 999999999                                                                                                                                                                                    |
| `search` | `string`  | No       | none    | Up to 100 characters. Trimmed; blank means missing. Found anywhere in the first name, the last name or the email, ignoring the case. Cannot contain `%`, `_`, `\`, `*`, `"`, `,`, `(`, `)` or NUL |

Each may appear once. Other parameters are ignored.

### Headers

| Name            | Required | Description                                                    |
| --------------- | -------- | -------------------------------------------------------------- |
| `Authorization` | No       | `Bearer <access_token>`. Without it the session cookie is used |

## Request body

None

## Response

### `200 OK`

Sent with `Cache-Control: no-store`.

| Field                | Type      | Description                                                          |
| -------------------- | --------- | -------------------------------------------------------------------- |
| `users`              | `array`   | The page, empty after the last one                                   |
| `users[].id`         | `uuid`    | User id                                                              |
| `users[].first_name` | `string`  | `""` when the profile has none                                       |
| `users[].last_name`  | `string`  | `""` when the profile has none                                       |
| `users[].email`      | `string`  | Email of the Supabase Auth user                                      |
| `users[].role`       | `string`  | `user` or `admin`                                                    |
| `users[].status`     | `string`  | `active` or `blocked`                                                |
| `total`              | `integer` | Matches of `search` (all users but the caller without it), all pages |

All users are listed, whatever their role and status, except the admin who makes the request (the database function leaves out `auth.uid()`, in the page and in the `total`). They are sorted by creation date, newest first, with the id as tie-break, so the pages are stable. A user just created ([`POST /api/users`](users-create.md)) is the first one of the first page.

```json
{
  "users": [
    {
      "id": "00000000-0000-0000-0000-000000000000",
      "first_name": "Anna",
      "last_name": "Rossi",
      "email": "anna@example.com",
      "role": "user",
      "status": "blocked"
    }
  ],
  "total": 1
}
```

## Error cases

Errors return JSON shaped `{ "message": string }`, except the `500` responses, which also include `"status": "error"`.

| Status                      | When                                                               | Example body                                                 |
| --------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------ |
| `400 Bad Request`           | Invalid `limit`                                                    | `{ "message": "Limit must be between 1 and 20" }`            |
| `400 Bad Request`           | Invalid `offset`                                                   | `{ "message": "Offset must be a non-negative integer" }`     |
| `400 Bad Request`           | Invalid `search` (not a string, too long, forbidden character)     | `{ "message": "Search contains invalid characters" }`        |
| `401 Unauthorized`          | No token                                                           | `{ "message": "Missing or invalid authorization header" }`   |
| `401 Unauthorized`          | Invalid, expired or revoked token                                  | `{ "message": "Session expired or invalid" }`                |
| `403 Forbidden`             | The account is blocked                                             | `{ "message": "Account blocked" }`                           |
| `403 Forbidden`             | Not an admin, or the database function refused the caller          | `{ "message": "Admin access required" }`                     |
| `405 Method Not Allowed`    | Any method other than `GET` and `POST`                             | `{ "message": "Method not allowed" }`                        |
| `429 Too Many Requests`     | Supabase rate limit                                                | `{ "message": "Too many requests, please try again later" }` |
| `500 Internal Server Error` | Unexpected server or database error, including a missing migration | `{ "status": "error", "message": "Internal server error" }`  |

## Example

```bash
curl "http://localhost:3000/api/users?limit=20" \
  -H "Authorization: Bearer $TOKEN"
```

## Notes

- **Database function:** `public.list_users(p_limit, p_offset, p_search)`, called with the caller's JWT. It is `security definer`, because the emails are in `auth.users`; the service role key is not used.
- **Checks inside the function:** the caller is an active admin and the session of the token is live in `auth.sessions`; otherwise it returns `null`. It also refuses a limit outside 1 to 20, a negative offset and a search over 100 characters. The search is matched with `ilike` on `profiles.first_name`, `profiles.last_name` and `auth.users.email`, in both the count and the page, so `total` counts the matches only; `\`, `%` and `_` in the term are escaped, so they never act as wildcards. The caller stays excluded. This matters because it can be called through PostgREST without this endpoint.
- **Sessions:** the function checks that the session still exists and is not past `not_after`. The inactivity timeout of Supabase Auth acts only on refresh, so a direct call can still succeed until the access token expires. `delete_own_account` has the same limit.
- **Checked manually** on 2026-12-07, through Swagger UI under `vercel dev`: the call of an admin works. Refused callers, pagination limits and direct PostgREST calls have not been checked against the database.
- **Performance:** the target is under 500 ms. Not measured yet.
- **Rate limit:** the application has none. Only the limits of Supabase apply.
