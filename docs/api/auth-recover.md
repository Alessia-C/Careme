# `POST /api/auth/recover`

Starts a password recovery: after checking the captcha token, asks Supabase Auth to email the user a link to reset the password. The answer is the same whether or not the email is registered. Called by the `/forgot-password` page of the frontend, see [Password recovery](../features/password-recovery.md).

|            |                                                                    |
| ---------- | ------------------------------------------------------------------ |
| **Method** | `POST`                                                             |
| **Path**   | `/api/auth/recover`                                                |
| **Source** | [`api/auth/_routes/recover.ts`](../../api/auth/_routes/recover.ts) |
| **Auth**   | None (public endpoint, it uses the Supabase anon key)              |
| **Status** | Experimental                                                       |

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
| `email`        | `string` | Yes      | Valid email format. Trimmed and lowercased before use                      | Email of the account to recover          |
| `captchaToken` | `string` | Yes      | Non-empty. Token from the Turnstile widget, valid once and for 300 seconds | Proof that the security check was passed |

```json
{
  "email": "anna.rossi@example.com",
  "captchaToken": "<token from the Turnstile widget>"
}
```

The body must not contain the address the link points to: the link target is built by the server, see Notes.

## Response

### `200 OK`

| Field     | Type     | Description                                                                           |
| --------- | -------- | ------------------------------------------------------------------------------------- |
| `message` | `string` | Always `"If the email is registered, you will receive a link to reset your password"` |

```json
{
  "message": "If the email is registered, you will receive a link to reset your password"
}
```

The body is identical for a registered and an unknown email. No cookie is set.

## Error cases

Errors return JSON shaped `{ "message": string }`, except the `500` responses, which also include `"status": "error"`.

| Status                       | When                                                                                                                                                                                                                                     | Example body                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `400 Bad Request`            | The body is missing or is not a JSON object                                                                                                                                                                                              | `{ "message": "Missing or invalid request body" }`                             |
| `400 Bad Request`            | `email` is missing, is not a string or is not a valid email. This is the only check on the email                                                                                                                                         | `{ "message": "Invalid email" }`                                               |
| `400 Bad Request`            | `captchaToken` is missing, empty, expired, already used or rejected by Cloudflare. Checked after the body validation and before Supabase. The message is the same in every case, see Notes                                               | `{ "message": "Captcha verification failed" }`                                 |
| `405 Method Not Allowed`     | The method is not `POST`                                                                                                                                                                                                                 | `{ "message": "Method not allowed" }`                                          |
| `415 Unsupported Media Type` | The `Content-Type` is not `application/json`                                                                                                                                                                                             | `{ "message": "Content-Type must be application/json" }`                       |
| `429 Too Many Requests`      | Supabase's rate limit is exceeded (`over_email_send_rate_limit` or `over_request_rate_limit`)                                                                                                                                            | `{ "message": "Too many requests, please try again later" }`                   |
| `503 Service Unavailable`    | Cloudflare is unreachable, does not answer within 5 seconds, answers with an error status or an invalid body, or `TURNSTILE_SECRET_KEY` is not set. Supabase is not called. The error is sent to Sentry (context `captcha-verification`) | `{ "message": "Captcha verification is unavailable, please try again later" }` |
| `500 Internal Server Error`  | `APP_URL` is missing or invalid, an env var of Supabase is missing, or Supabase returns another error. The error is sent to Sentry                                                                                                       | `{ "status": "error", "message": "Internal server error" }`                    |

## Example

```bash
curl -X POST http://localhost:3000/api/auth/recover \
  -H "Content-Type: application/json" \
  -d '{"email":"anna.rossi@example.com","captchaToken":"<token>"}'
```

## Notes

- **Captcha (Cloudflare Turnstile):** the body is validated first (the other `400` errors above), then `captchaToken` is verified with Cloudflare `siteverify` (`requireCaptcha()` in [`api/_lib/captcha.ts`](../../api/_lib/captcha.ts)), and only then Supabase is called. The token comes from the widget on the page and is valid once and for 300 seconds. A missing, empty, expired, reused or rejected token always gets the same `400` `Captcha verification failed`, so the answer says nothing about which emails are registered. The check is fail-closed: if Cloudflare cannot give a clear verdict the answer is `503` and Supabase is never called. The `503` is told apart from an outage of the service by its message (constants in [`shared/captcha.ts`](../../shared/captcha.ts)): the frontend shows an error on the form, not the outage page. The client IP sent to Cloudflare as `remoteip` comes from the `x-vercel-forwarded-for` header (set by Vercel); if it is missing the check still runs. Only `login`, `signup` and `recover` require a token: `refresh`, `me`, `logout` and `reset` do not change.
- **Test keys:** with the public Turnstile test secret (`1x0000000000000000000000000000000AA`, used in Preview, Development and CI) every non-empty token passes, so on a preview the captcha does not stop a script. Real keys are set only in Production. Preview deployments must be protected separately (issue [#296](https://github.com/Alessia-C/Careme/issues/296)).
- **No account enumeration:** the only rejection tied to the email is its format, which says nothing about which emails are registered. Supabase answers success for an unknown email too, so any other error is a real fault. The `429` limit is project-wide and does not depend on the email either.
- **Link target (`redirectTo`):** built from the `APP_URL` environment variable as `<APP_URL>/reset-password`, never from the request. A caller-controlled address would be an open redirect that sends the reset token to another site. If `APP_URL` is missing the endpoint answers `500`.
- **Supabase configuration (required, done in the dashboard, not in code):**
  - The **Reset Password** email template is **not** modified: the project has no custom SMTP, so the default template cannot be edited. The default link goes to Supabase, which verifies it and redirects the browser to `<APP_URL>/reset-password#access_token=...&refresh_token=...`.
  - `<APP_URL>/reset-password` must be listed in the project's **Redirect URLs** (Authentication → URL Configuration). Otherwise Supabase ignores `redirectTo` and falls back to the **Site URL**.
  - The **Site URL** must be set to the app URL.
- **Frontend:** the page at `/reset-password` reads `access_token` and `refresh_token` from the URL fragment, removes the fragment from the URL and sends the tokens with the new password to [`/api/auth/reset`](auth-reset.md), see [Password recovery](../features/password-recovery.md). The `/reset-password` rewrite and the `Referrer-Policy: no-referrer` header are set in [`vercel.json`](../../vercel.json).
- **Security log:** every valid request writes a `password_reset_requested` event with no user, whether or not the email is registered. The answer does not change.
- **Requires** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `APP_URL` and `TURNSTILE_SECRET_KEY` (see the [README](../../README.md#environment-variables)). `SUPABASE_SECRET_KEY` is used only to send the client IP to Supabase Auth (`Sb-Forwarded-For`), so its rate limits count each user apart: if it is missing, the endpoint answers `500`. The service role key is used only to write the [security log](../features/security-events.md): if it is missing, the endpoint still answers as usual and the failure is reported to Sentry.
- Locally, run it with `vercel dev`: `npm run dev` does not serve `/api/*`. Set `APP_URL=http://localhost:3000`.
