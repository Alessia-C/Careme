# `POST /api/auth/login`

Checks the captcha token, then authenticates a user through Supabase Auth and sets the session in two HttpOnly cookies (access and refresh token). Rejects blocked accounts. Called by the login form of the frontend.

|            |                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| **Method** | `POST`                                                                                                           |
| **Path**   | `/api/auth/login`                                                                                                |
| **Source** | [`api/auth/_routes/login.ts`](../../api/auth/_routes/login.ts)                                                   |
| **Auth**   | None (public endpoint, it uses the Supabase anon key). It issues the session cookies used by protected endpoints |
| **Status** | Experimental                                                                                                     |

## Parameters

### Path parameters

None.

### Query parameters

None.

### Headers

| Name           | Required | Description        |
| -------------- | -------- | ------------------ |
| `Content-Type` | Yes      | `application/json` |

## Request body

`Content-Type: application/json`

| Field          | Type     | Required | Constraints                                                                | Description                              |
| -------------- | -------- | -------- | -------------------------------------------------------------------------- | ---------------------------------------- |
| `email`        | `string` | Yes      | Valid email format. Trimmed and lowercased before use                      | Login email                              |
| `password`     | `string` | Yes      | Any string (verified by Supabase, not by the policy)                       | User's password                          |
| `captchaToken` | `string` | Yes      | Non-empty. Token from the Turnstile widget, valid once and for 300 seconds | Proof that the security check was passed |

```json
{
  "email": "anna.rossi@example.com",
  "password": "Valid123!",
  "captchaToken": "<token from the Turnstile widget>"
}
```

## Response

### `200 OK`

| Field             | Type     | Description                                                                                                                                      |
| ----------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `message`         | `string` | Always `"Login successful"`                                                                                                                      |
| `user.id`         | `string` | User id (same as `profiles.id`)                                                                                                                  |
| `user.email`      | `string` | User email                                                                                                                                       |
| `user.role`       | `string` | `user` or `admin`. A UI hint only, see Notes                                                                                                     |
| `user.first_name` | `string` | `profiles.first_name`. `""` when the profile has no first name, see Notes                                                                        |
| `user.last_name`  | `string` | `profiles.last_name`. `""` when the profile has no last name, see Notes                                                                          |
| `expires_at`      | `number` | Unix time in seconds when the access token expires. The page uses it to renew the session, see [Session renewal](../features/session-renewal.md) |

The body contains no `session` and no tokens. Both tokens are sent only in one `Set-Cookie` header (an array of two cookies):

| Cookie                                                                              | Attributes                                                        |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `__Host-sb-access-token=<access_token>` (`sb-access-token` under `vercel dev`)      | `HttpOnly; SameSite=Strict; Path=/; Max-Age=<expires_in>; Secure` |
| `__Secure-sb-refresh-token=<refresh_token>` (`sb-refresh-token` under `vercel dev`) | `HttpOnly; SameSite=Strict; Path=/api/auth; Secure`               |

The access token `Max-Age` is its lifetime in seconds (`expires_in`); the refresh cookie has no `Max-Age`: it is a session cookie that disappears when the browser is closed. `Secure` is omitted when `VERCEL_ENV` is `development` (`vercel dev` serves plain http).

```json
{
  "message": "Login successful",
  "user": {
    "id": "0b6c...",
    "email": "anna.rossi@example.com",
    "role": "user",
    "first_name": "Jane",
    "last_name": "Doe"
  },
  "expires_at": 1793000000
}
```

## Error cases

Errors return JSON shaped `{ "message": string }`, except the `500` responses, which also include `"status": "error"`.

| Status                       | When                                                                                                                                                                                                                                     | Example body                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `400 Bad Request`            | The body is missing or is not a JSON object                                                                                                                                                                                              | `{ "message": "Missing or invalid request body" }`                             |
| `400 Bad Request`            | `email` or `password` is missing or not a string                                                                                                                                                                                         | `{ "message": "Email and password are required" }`                             |
| `400 Bad Request`            | `email` is not a valid email                                                                                                                                                                                                             | `{ "message": "Invalid email" }`                                               |
| `400 Bad Request`            | `captchaToken` is missing, empty, expired, already used or rejected by Cloudflare. The message is the same in every case, see Notes                                                                                                      | `{ "message": "Captcha verification failed" }`                                 |
| `400 Bad Request`            | Wrong email or password. The message is generic on purpose, see Notes                                                                                                                                                                    | `{ "message": "Invalid email or password" }`                                   |
| `403 Forbidden`              | The profile is `blocked`                                                                                                                                                                                                                 | `{ "message": "Account blocked" }`                                             |
| `403 Forbidden`              | Supabase reports a banned user or an unconfirmed email (only after valid credentials)                                                                                                                                                    | `{ "message": "Account not allowed to log in" }`                               |
| `405 Method Not Allowed`     | The method is not `POST`                                                                                                                                                                                                                 | `{ "message": "Method not allowed" }`                                          |
| `415 Unsupported Media Type` | The `Content-Type` is not `application/json` (blocks cross-site form posts, see Notes)                                                                                                                                                   | `{ "message": "Content-Type must be application/json" }`                       |
| `429 Too Many Requests`      | Supabase's request rate limit is exceeded                                                                                                                                                                                                | `{ "message": "Too many requests, please try again later" }`                   |
| `503 Service Unavailable`    | Cloudflare is unreachable, does not answer within 5 seconds, answers with an error status or an invalid body, or `TURNSTILE_SECRET_KEY` is not set. Supabase is not called. The error is sent to Sentry (context `captcha-verification`) | `{ "message": "Captcha verification is unavailable, please try again later" }` |
| `500 Internal Server Error`  | An env var is missing, or Supabase or the status check or role read fails. The error is sent to Sentry                                                                                                                                   | `{ "status": "error", "message": "Internal server error" }`                    |

## Example

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"anna.rossi@example.com","password":"Valid123!","captchaToken":"<token>"}'
```

## Notes

- **Session cookies:** the access token is set as the `__Host-sb-access-token` cookie (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, `Max-Age` = `expires_in`), built by `buildSessionCookie()` in [`api/_lib/auth.ts`](../../api/_lib/auth.ts). Scripts on the page cannot read it, which limits the impact of XSS. The refresh token is set as a second cookie, see below. No cookie is set on any error response.
- **Refresh token:** set as the `__Secure-sb-refresh-token` cookie (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth`, no `Max-Age`; `sb-refresh-token` under `vercel dev`) and never returned in the body. It is sent only to `/api/auth/*` and is used by [`/api/auth/refresh`](auth-refresh.md) to renew the session.
- **Protected endpoints:** `withAuth` accepts the token from the `Authorization: Bearer` header (which has priority) or from this cookie. API clients such as curl can keep using the header, but they now have to take the token from the `Set-Cookie` header, since it is no longer in the body.
- **CSRF:** because the browser now sends credentials automatically, cross-site request forgery is mitigated by `SameSite=Strict`: the cookie is not sent on cross-site requests. There is no CSRF token. Requests must stay same-site, and state-changing endpoints must not use `GET`.
- **Logout:** [`/api/auth/logout`](auth-logout.md) reads the token from this cookie (or the header), revokes the session and deletes both cookies with `Max-Age=0`.
- **Generic credentials error:** unknown email and wrong password return the same `400`, so the endpoint does not reveal which emails are registered.
- **Blocked users (revoke):** the session Supabase just created is revoked (`signOut`, scope `local`) before the `403`, so no valid token is left on Supabase. It is best effort: if the revoke fails the answer is still `403` and the error is reported to Sentry.
- **Blocked users:** Supabase Auth ignores `profiles.status` and issues a token anyway. The endpoint then calls the `is_active()` database function with the new token (RLS applies) and returns `403` without the tokens when the profile is not active. When an admin blocks a user, the user is also banned on Supabase Auth ([`PUT /api/users/:id`](users-update.md)), so Supabase itself refuses the login (the `403` above) and the refresh ([`/api/auth/refresh`](auth-refresh.md) answers `403` and clears the cookies). A user banned from the dashboard gets the same answers. Access tokens issued before the block are refused by Supabase on the next `withAuth` check, and RLS blocks their data access anyway.
- **Names:** `profiles.first_name` and `profiles.last_name` are read in the same query as the role, with the caller's JWT. They are nullable in the database: a `null` is returned as `""`, so the page never has to handle `null`. Any other type makes the endpoint return `500`. They are only used for display (the header badge), never for authorization.
- **Role:** read from `profiles.role` with the caller's JWT (RLS applies). The client can use it to show or hide UI, but it is never an authorization: the API and RLS check the role in the database on every request. An unexpected value makes the endpoint return `500` instead of passing it on.
- **Cookie name and CSRF:** the cookie is named `__Host-sb-access-token` (browsers reject a `__Host-` cookie set with a wider `Domain`, which prevents cookie tossing from sibling subdomains). Under `vercel dev` (plain http) it is `sb-access-token` without `Secure`. Because `SameSite` does not stop a cross-site request from _setting_ a cookie, the endpoint accepts only `Content-Type: application/json` (`415` otherwise): a cross-site HTML form cannot send it without a CORS preflight, so it cannot log a victim into the attacker's account.
- **Security log:** a `400` for wrong credentials writes a `login_failed` event, with no user and the truncated IP. A banned account, an unconfirmed email and a rate limit are not logged. The answer does not change.
- **Captcha (Cloudflare Turnstile):** the body is validated first (the other `400` errors above), then `captchaToken` is verified with Cloudflare `siteverify` (`requireCaptcha()` in [`api/_lib/captcha.ts`](../../api/_lib/captcha.ts)), and only then Supabase is called. The token comes from the widget on the page and is valid once and for 300 seconds. A missing, empty, expired, reused or rejected token always gets the same `400` `Captcha verification failed`, so the answer says nothing about which emails are registered. The check is fail-closed: if Cloudflare cannot give a clear verdict the answer is `503` and Supabase is never called. The `503` is told apart from an outage of the service by its message (constants in [`shared/captcha.ts`](../../shared/captcha.ts)): the frontend shows an error on the form, not the outage page. The client IP sent to Cloudflare as `remoteip` comes from the `x-vercel-forwarded-for` header (set by Vercel); if it is missing the check still runs. Only `login`, `signup` and `recover` require a token: `refresh`, `me`, `logout` and `reset` do not change.
- **Test keys:** with the public Turnstile test secret (`1x0000000000000000000000000000000AA`, used in Preview, Development and CI) every non-empty token passes, so on a preview the captcha does not stop a script. Real keys are set only in Production. Preview deployments must be protected separately (issue [#296](https://github.com/Alessia-C/Careme/issues/296)).
- **Requires** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY` and `TURNSTILE_SECRET_KEY` (see the [README](../../README.md#environment-variables)). The secret key is used only to send the client IP to Supabase Auth (`Sb-Forwarded-For`), so its rate limits count each user apart: if it is missing, the endpoint answers `500`. The service role key is used only to write the [security log](../features/security-events.md): if it is missing, the endpoint still answers as usual and the failure is reported to Sentry.
- Locally, run it with `vercel dev`: `npm run dev` does not serve `/api/*`.
