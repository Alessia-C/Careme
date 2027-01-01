# `POST /api/auth/signup`

Checks the captcha token, then registers a new user through Supabase Auth and enforces the password policy server-side. Called by the signup form of the frontend.

|            |                                                                  |
| ---------- | ---------------------------------------------------------------- |
| **Method** | `POST`                                                           |
| **Path**   | `/api/auth/signup`                                               |
| **Source** | [`api/auth/_routes/signup.ts`](../../api/auth/_routes/signup.ts) |
| **Auth**   | None (public endpoint, it uses the Supabase anon key)            |
| **Status** | Experimental                                                     |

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

| Field          | Type     | Required | Constraints                                                                                                     | Description                                     |
| -------------- | -------- | -------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `firstName`    | `string` | Yes      | 1–50 chars after trimming, no NUL                                                                               | User's first name                               |
| `lastName`     | `string` | Yes      | 1–50 chars after trimming, no NUL                                                                               | User's last name                                |
| `email`        | `string` | Yes      | Valid email format. Trimmed and lowercased before use                                                           | Login email                                     |
| `password`     | `string` | Yes      | 8–20 characters, with at least one uppercase letter, one lowercase letter, one number and one special character | Password, validated with `shared/validation.ts` |
| `captchaToken` | `string` | Yes      | Non-empty. Token from the Turnstile widget, valid once and for 300 seconds                                      | Proof that the security check was passed        |

Both names are trimmed before they are saved. Any other field is ignored. In particular `role` and `status` can never be set from the request.

```json
{
  "firstName": "Anna",
  "lastName": "Rossi",
  "email": "anna.rossi@example.com",
  "password": "Valid123!",
  "captchaToken": "<token from the Turnstile widget>"
}
```

## Response

### `201 Created`

| Field     | Type     | Description                  |
| --------- | -------- | ---------------------------- |
| `message` | `string` | Always `"Signup successful"` |

```json
{
  "message": "Signup successful"
}
```

## Error cases

Errors return JSON shaped `{ "message": string }`, except the `500` responses, which also include `"status": "error"`.

| Status                       | When                                                                                                                                                                                                                                     | Example body                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `400 Bad Request`            | The body is missing or is not a JSON object                                                                                                                                                                                              | `{ "message": "Missing or invalid request body" }`                                   |
| `400 Bad Request`            | `firstName` or `lastName` is missing, not a string, blank, longer than 50 characters or holds a NUL                                                                                                                                      | `{ "message": "First name is required (max 50 characters)" }`                        |
| `400 Bad Request`            | `email` is missing, not a string or not a valid email                                                                                                                                                                                    | `{ "message": "Invalid email" }`                                                     |
| `400 Bad Request`            | `password` is missing, not a string or does not meet the policy                                                                                                                                                                          | `{ "message": "Invalid password: use 8-20 characters with an uppercase letter, …" }` |
| `400 Bad Request`            | `captchaToken` is missing, empty, expired, already used or rejected by Cloudflare. Checked after the body validation and before Supabase. The message is the same in every case, see Notes                                               | `{ "message": "Captcha verification failed" }`                                       |
| `400 Bad Request`            | The email is already registered, or the account limit is reached. The message is generic on purpose, see Notes                                                                                                                           | `{ "message": "Unable to complete signup" }`                                         |
| `405 Method Not Allowed`     | The method is not `POST`                                                                                                                                                                                                                 | `{ "message": "Method not allowed" }`                                                |
| `415 Unsupported Media Type` | The `Content-Type` is not `application/json` (blocks cross-site form posts, see Notes)                                                                                                                                                   | `{ "message": "Content-Type must be application/json" }`                             |
| `429 Too Many Requests`      | Supabase's email or request rate limit is exceeded (limits are project-wide, not per user)                                                                                                                                               | `{ "message": "Too many requests, please try again later" }`                         |
| `503 Service Unavailable`    | Cloudflare is unreachable, does not answer within 5 seconds, answers with an error status or an invalid body, or `TURNSTILE_SECRET_KEY` is not set. Supabase is not called. The error is sent to Sentry (context `captcha-verification`) | `{ "message": "Captcha verification is unavailable, please try again later" }`       |
| `500 Internal Server Error`  | `SUPABASE_URL` or `SUPABASE_ANON_KEY` is not set, or Supabase fails for another reason. The error is sent to Sentry                                                                                                                      | `{ "status": "error", "message": "Internal server error" }`                          |

## Example

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"firstName":"Anna","lastName":"Rossi","email":"anna.rossi@example.com","password":"Valid123!","captchaToken":"<token>"}'
```

## Notes

- **Creates real data.** There is a single Supabase project shared by local dev, previews and production, so every successful call creates a real user.
- **Profile creation:** the endpoint does not insert into `profiles`. The `handle_new_user` trigger creates the row from the signup metadata, taking only `first_name` and `last_name`. `role` and `status` always use the database defaults.
- **Duplicate emails:** both when Supabase returns `user_already_exists` and when it returns a user with no identities (what it does with email confirmation on), the response is the same generic `400`. This avoids revealing which emails are registered.
- **Account limit:** over `MAX_ACCOUNTS` (1,000) a trigger on `profiles` refuses the new account and Auth answers with a generic database error, which the API maps to the same `400` as a duplicate email. A different answer would tell which emails exist, because a duplicate never reaches the insert. The refusal is sent to Sentry (context `account-limit`, no email or message), so the "new issue" alert warns that signup closed. Details: [Account limit](../features/account-limit.md).
- **Unconfirmed existing users:** with email confirmation on, a repeated signup for an email that was never confirmed is not detected as a duplicate. It returns `201` and Supabase sends the confirmation email again, which counts toward the rate limit.
- **Rate limit:** the built-in Supabase email sender allows very few emails per hour for the whole project, so a burst of signups can block everyone. Configure a custom SMTP server before release.
- **Captcha (Cloudflare Turnstile):** the body is validated first (the other `400` errors above), then `captchaToken` is verified with Cloudflare `siteverify` (`requireCaptcha()` in [`api/_lib/captcha.ts`](../../api/_lib/captcha.ts)), and only then Supabase is called. The token comes from the widget on the page and is valid once and for 300 seconds. A missing, empty, expired, reused or rejected token always gets the same `400` `Captcha verification failed`, so the answer says nothing about which emails are registered. The check is fail-closed: if Cloudflare cannot give a clear verdict the answer is `503` and Supabase is never called. The `503` is told apart from an outage of the service by its message (constants in [`shared/captcha.ts`](../../shared/captcha.ts)): the frontend shows an error on the form, not the outage page. The client IP sent to Cloudflare as `remoteip` comes from the `x-vercel-forwarded-for` header (set by Vercel); if it is missing the check still runs. Only `login`, `signup` and `recover` require a token: `refresh`, `me`, `logout` and `reset` do not change.
- **Test keys:** with the public Turnstile test secret (`1x0000000000000000000000000000000AA`, used in Preview, Development and CI) every non-empty token passes, so on a preview the captcha does not stop a script. Real keys are set only in Production. Preview deployments must be protected separately (issue [#296](https://github.com/Alessia-C/Careme/issues/296)).
- **Requires** `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `TURNSTILE_SECRET_KEY` (see the [README](../../README.md#environment-variables)). `SUPABASE_SECRET_KEY` is used only to send the client IP to Supabase Auth (`Sb-Forwarded-For`), so its rate limits count each user apart: if it is missing, the endpoint answers `500`. The service role key is not used.
- Locally, run it with `vercel dev`: `npm run dev` does not serve `/api/*`.
