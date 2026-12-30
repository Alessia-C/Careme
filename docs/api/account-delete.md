# `DELETE /api/account`

Permanently deletes the account of the authenticated user, together with their profile, their products and their Supabase Auth audit log entries. There is no soft delete and no undo. Used by the [profile drawer](../features/delete-account.md).

> **Applied.** The migration [`20261128100000_add_delete_own_account.sql`](../../supabase/migrations/20261128100000_add_delete_own_account.sql) is applied to the Supabase project since 2026-11-29. Before that the endpoint answered `500` to a user with role `user`.

|            |                                                                              |
| ---------- | ---------------------------------------------------------------------------- |
| **Method** | `DELETE`                                                                     |
| **Path**   | `/api/account`                                                               |
| **Source** | [`api/account/_routes/remove.ts`](../../api/account/_routes/remove.ts)       |
| **Auth**   | Supabase user JWT (`Authorization: Bearer <access_token>` or session cookie) |
| **Status** | Experimental                                                                 |

## Parameters

### Path parameters

None

### Query parameters

None

### Headers

| Name            | Required | Description                                                    |
| --------------- | -------- | -------------------------------------------------------------- |
| `Authorization` | No       | `Bearer <access_token>`. Without it the session cookie is used |

## Request body

None. No password or confirmation is asked. Nothing in the request chooses the account: it is always the one of the token, and an id sent in the body, path parameters or query is ignored.

## Response

### `204 No Content`

The account was deleted. The response has no body, has `Cache-Control: no-store` and clears both session cookies in a single `Set-Cookie` header (an array of two cookies):

| Cookie                                                               | Attributes                                                     |
| -------------------------------------------------------------------- | -------------------------------------------------------------- |
| `__Host-sb-access-token=` (`sb-access-token` under `vercel dev`)     | `HttpOnly; SameSite=Strict; Path=/; Max-Age=0; Secure`         |
| `__Secure-sb-refresh-token=` (`sb-refresh-token` under `vercel dev`) | `HttpOnly; SameSite=Strict; Path=/api/auth; Max-Age=0; Secure` |

`Secure` is omitted under `vercel dev`. No other response of this endpoint sets or clears cookies, so after a failure the caller stays logged in.

## Error cases

Errors return JSON shaped `{ "message": string }`, except the `500` responses, which also include `"status": "error"`.

The checks run in this order, and the first that fails answers: JSON parsing of a body (only if one is sent as JSON), path and method, authentication and account status (`withAuth`), role, database function.

| Status                       | When                                                                                                                        | Example body                                                 |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `400 Bad Request`            | A JSON body is sent and it is malformed or larger than 10 KB                                                                | `{ "message": "Missing or invalid request body" }`           |
| `401 Unauthorized`           | No token                                                                                                                    | `{ "message": "Missing or invalid authorization header" }`   |
| `401 Unauthorized`           | Invalid, expired or revoked token, which includes the token of an account already deleted                                   | `{ "message": "Session expired or invalid" }`                |
| `403 Forbidden`              | The account is blocked, whatever its role. Answered by `withAuth`                                                           | `{ "message": "Account blocked" }`                           |
| `403 Forbidden`              | The caller is an admin. The database function is not called                                                                 | `{ "message": "Admins cannot delete their own account" }`    |
| `403 Forbidden`              | The database function did not answer `true`, e.g. the role, the status or the session changed after `withAuth` checked them | `{ "message": "Account cannot be deleted" }`                 |
| `405 Method Not Allowed`     | Any method other than `GET`, `PUT` and `DELETE`                                                                             | `{ "message": "Method not allowed" }`                        |
| `415 Unsupported Media Type` | A JSON body is sent with an unsupported charset or encoding                                                                 | `{ "message": "Content-Type must be application/json" }`     |
| `429 Too Many Requests`      | Supabase rate limit, in the token check or in the deletion call                                                             | `{ "message": "Too many requests, please try again later" }` |
| `500 Internal Server Error`  | Unexpected server or database error, including the database function missing if the migration is not applied                | `{ "status": "error", "message": "Internal server error" }`  |

## Example

**This permanently deletes real data**: there is a single Supabase project shared by local dev, previews and production.

```bash
curl -i -X DELETE http://localhost:3000/api/account \
  -H "Authorization: Bearer $TOKEN"
```

## Notes

- **Database function:** the endpoint calls `public.delete_own_account()` with the caller's JWT (`createUserClient`). The function is `security definer`, because authenticated users have no rights on the `auth` schema, and takes no parameter: the id is `auth.uid()`. The service role key is not used, so the API cannot say which account to delete (the reason for preferring it to `auth.admin.deleteUser`). `execute` is revoked from `public` and `anon` and granted to `authenticated`.
- **Security log:** `delete_own_account()` also inserts an `account_deleted_by_user` row into `security_events` (user id, no IP) in the same transaction, just before returning `true`. If that insert fails, the function raises and the whole deletion is rolled back: the answer is a `500` and the account is still there. See [Security events](../features/security-events.md).
- **Checks inside the function:** `security definer` bypasses RLS, so the function checks that the caller's profile has role `user` and status `active`, and that the session of the token (`session_id` claim) still exists in `auth.sessions` for that user and is not past `not_after`. Otherwise it returns `false` without deleting anything. It locks the profile row (`for update`), so role and status cannot change before the deletion is committed.
- **What is deleted:** the `auth.audit_log_entries` rows whose payload has the user id in `actor_id` or `traits.user_id`, then the `auth.users` row. The `profiles` row and the `products` rows follow through the `on delete cascade` foreign keys. The audit log filter relies on the expected shape of the payload and has **not been verified** against real rows: `auth.audit_log_entries` had no rows on 2026-11-28. What is not deleted is listed in [Delete account](../features/delete-account.md#data).
- **Atomicity:** everything runs in one transaction, so a database error rolls back the whole deletion.
- **Migration check:** the migration fails, changing nothing, if the role that applies it cannot read and delete from `auth.users` and `auth.audit_log_entries`, or cannot read `auth.sessions`.
- **Not idempotent in its status code:** a second request with the same token answers `401`, because the user no longer exists. This is also what a client gets when it retries after a success whose response was lost. Two requests running at the same time may instead give the second one a `403` (from reading the code, not tested).
- **Direct calls:** the function can also be called through PostgREST (the Supabase REST API) with the user's JWT, without going through this endpoint. The database checks apply there too, including the session one: an access token whose session was revoked (logout, password change) deletes nothing, even before it expires. The token of a live session is enough.
- **CSRF:** the session cookies are `SameSite=Strict`. The endpoint has no body, so it does not check `Content-Type`.
- **Rate limit:** the application has none. Only the limits of Supabase apply.
- **Cache:** `Cache-Control: no-store` is set on every response produced after `withAuth` accepts the caller. The `401`, the `403 "Account blocked"` and the `405` do not set it.
- **Response time:** the target is under 5 seconds. Checked manually on 2026-11-29 against the production project.
- **Requires** `SUPABASE_URL` and `SUPABASE_ANON_KEY` (see the [README](../../README.md#environment-variables)).
- The path also serves `GET` ([`GET /api/account`](account-get.md)) and `PUT` ([`PUT /api/account`](account-update.md)) through `withMethods`.
