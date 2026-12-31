# `POST /api/users`

Creates a user account with a chosen role and status, for onboarding or testing. Admins only. The "Create User" drawer of the admin home calls it ([user creation](../features/user-create.md)).

|            |                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------- |
| **Method** | `POST`                                                                                   |
| **Path**   | `/api/users`                                                                             |
| **Source** | [`api/users/_routes/create.ts`](../../api/users/_routes/create.ts)                       |
| **Auth**   | Supabase user JWT (`Authorization: Bearer <access_token>` or session cookie), admin only |
| **Status** | Experimental                                                                             |

## Parameters

### Path parameters

None

### Query parameters

None

### Headers

| Name            | Required | Description                                                    |
| --------------- | -------- | -------------------------------------------------------------- |
| `Authorization` | No       | `Bearer <access_token>`. Without it the session cookie is used |
| `Content-Type`  | Yes      | `application/json`                                             |

## Request body

`Content-Type: application/json`, at most 1 KB.

| Field        | Type     | Required | Constraints               | Description               |
| ------------ | -------- | -------- | ------------------------- | ------------------------- |
| `first_name` | `string` | Yes      | 1–50 chars after trimming | First name                |
| `last_name`  | `string` | Yes      | 1–50 chars after trimming | Last name                 |
| `email`      | `string` | Yes      | Valid email address       | Trimmed and lowercased    |
| `role`       | `string` | Yes      | `user` or `admin`         | Role of the new account   |
| `status`     | `string` | Yes      | `active` or `blocked`     | Status of the new account |

Other fields are ignored, including a password.

```json
{
  "first_name": "Anna",
  "last_name": "Rossi",
  "email": "anna@example.com",
  "role": "user",
  "status": "active"
}
```

## Response

### `201 Created`

Sent with `Cache-Control: no-store`.

| Field               | Type      | Description                                                       |
| ------------------- | --------- | ----------------------------------------------------------------- |
| `user.id`           | `uuid`    | Id of the new user                                                |
| `user.first_name`   | `string`  | As saved                                                          |
| `user.last_name`    | `string`  | As saved                                                          |
| `user.email`        | `string`  | As saved                                                          |
| `user.role`         | `string`  | `user` or `admin`                                                 |
| `user.status`       | `string`  | `active` or `blocked`                                             |
| `recoveryEmailSent` | `boolean` | `false` for a `blocked` user, or when the email could not be sent |

```json
{
  "user": {
    "id": "00000000-0000-0000-0000-000000000000",
    "first_name": "Anna",
    "last_name": "Rossi",
    "email": "anna@example.com",
    "role": "user",
    "status": "active"
  },
  "recoveryEmailSent": true
}
```

## Error cases

Errors return JSON shaped `{ "message": string }`, except the `500` responses, which also include `"status": "error"`.

| Status                       | When                                             | Example body                                                  |
| ---------------------------- | ------------------------------------------------ | ------------------------------------------------------------- |
| `400 Bad Request`            | Missing or invalid body                          | `{ "message": "Missing or invalid request body" }`            |
| `400 Bad Request`            | Invalid first or last name                       | `{ "message": "First name is required (max 50 characters)" }` |
| `400 Bad Request`            | Invalid email                                    | `{ "message": "Invalid email" }`                              |
| `400 Bad Request`            | Email refused by Supabase                        | `{ "message": "Invalid email" }`                              |
| `400 Bad Request`            | Invalid role                                     | `{ "message": "Role must be user or admin" }`                 |
| `400 Bad Request`            | Invalid status                                   | `{ "message": "Status must be active or blocked" }`           |
| `401 Unauthorized`           | No token                                         | `{ "message": "Missing or invalid authorization header" }`    |
| `401 Unauthorized`           | Invalid, expired or revoked token                | `{ "message": "Session expired or invalid" }`                 |
| `403 Forbidden`              | The account is blocked                           | `{ "message": "Account blocked" }`                            |
| `403 Forbidden`              | Not an admin                                     | `{ "message": "Admin access required" }`                      |
| `405 Method Not Allowed`     | Any method other than `GET` and `POST`           | `{ "message": "Method not allowed" }`                         |
| `409 Conflict`               | The email belongs to an account                  | `{ "message": "Email already registered" }`                   |
| `409 Conflict`               | The account limit is reached                     | `{ "message": "Account limit reached (max 1000)" }`           |
| `415 Unsupported Media Type` | The body is not JSON                             | `{ "message": "Content-Type must be application/json" }`      |
| `429 Too Many Requests`      | Supabase rate limit (see "If saving them fails") | `{ "message": "Too many requests, please try again later" }`  |
| `500 Internal Server Error`  | Missing env var, or unexpected Supabase error    | `{ "status": "error", "message": "Internal server error" }`   |

## Example

This creates a real account: there is a single Supabase project, shared with production.

```bash
curl -X POST http://localhost:3000/api/users \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Anna","last_name":"Rossi","email":"anna@example.com","role":"user","status":"active"}'
```

## Notes

- **Initial password:** none is set, so there is no temporary secret. The email is marked as confirmed, and an `active` user receives the standard password recovery email, whose link opens `<APP_URL>/reset-password` (see [`auth-recover`](auth-recover.md)). Its text cannot be changed without a custom SMTP.
- **Email not sent:** the account stays and the answer is still `201`. The user can ask for the link again from the "forgot password" page. A failure other than a rate limit is reported to Sentry with the user id only.
- **Service role:** used only to create the Auth user and, if needed, to delete it. This bypasses the database, so the admin check of the API is the only one on that call.
- **Role and status:** saved with the caller's JWT, also when they are the defaults, so RLS and `prevent_privilege_change` check the caller again.
- **If saving them fails:** the new user is deleted, with one retry. If both attempts fail, an `active` account with role `user` remains, even if `blocked` was asked: Sentry receives its id (tag `delete-orphan-user`) and it must be removed by hand. A new request for that email answers `409`. The same account remains if the function is stopped between the two writes.
- **Account limit:** at `MAX_ACCOUNTS` (1,000) the trigger on `profiles` refuses the account, and the API answers `409` with the real reason, because the caller is an admin. Turning off "User Signups" in Supabase is expected not to stop this endpoint (to verify by hand). The refusal is also sent to Sentry (context `account-limit`), because the same answer hides a real database failure. See [Account limit](../features/account-limit.md).
- **Duplicate email:** the `409` is shown to the admin as is, because only an admin can call this endpoint and the users list already shows every email. Signup answers a generic `400` instead, on purpose ([`auth-signup`](auth-signup.md)). If this endpoint opens to other roles, answer the same generic way.
- **Feature:** [user creation](../features/user-create.md).
- **Requires** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and, for an `active` user, `APP_URL` (see the [README](../../README.md#environment-variables)).
- **Not checked yet against the real database:** RLS and the trigger on the update, the creation without a password, the recovery email and its delivery. The tests use a fake Supabase.
- **Performance:** the target is under 1 second. Not measured yet; sending the email is part of the request.
- **Rate limit:** the application has none. Only the limits of Supabase apply.
