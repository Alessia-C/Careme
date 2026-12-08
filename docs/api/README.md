# API documentation

The backend is a set of Vercel serverless functions in [`api/`](../../api/). A standalone endpoint is a file `api/<name>.ts`, served at `/api/<name>`. A domain with several endpoints (today `auth`, `products`, `account` and `users`) is one Express app exposed as a catch-all function (`api/auth/[...path].ts`; `products`, `account` and `users` have both an `index.ts` and a `[...path].ts`, because a catch-all never matches the domain path itself, e.g. `/api/account`): its router, handlers and tests live in files and folders starting with `_` (`api/auth/_app.ts`, `_router.ts`, `_routes/<endpoint>.ts`), which Vercel does not deploy as functions.

- **Local base URL:** `http://localhost:3000` (run with `vercel dev`, see the [README](../../README.md#running-the-app))
- **Preview/production base URL:** the Vercel deployment URL

## OpenAPI and Swagger UI

[`openapi.yaml`](openapi.yaml) describes the same endpoints in OpenAPI 3, next to the documents listed below. To browse it, start `vercel dev` and, in a second terminal, `npm run docs:api`, then open <http://127.0.0.1:3001>. `/api/*` calls are forwarded to `vercel dev` on port 3000.

Swagger UI is for local development only: it is not built or deployed.

**It talks to real data**: there is a single Supabase project, shared with production. For this reason only `GET` calls are sent. To send the others, restart with `npm run docs:api -- --allow-writes`, and use a test account.

- Login is a `POST`: without `--allow-writes`, paste an access token in **Authorize** to call the protected `GET` endpoints.
- The script refuses to start when `NODE_ENV` or `VERCEL_ENV` say it is deployed. This does not protect the data: a local run reaches the same database.
- After a login, the local cookies have no `Secure` flag and cookies ignore the port, so the browser sends them to any service on `127.0.0.1`. Log out (`POST /api/auth/logout`) when you are done.

## Endpoints

| Method   | Path                                           | Auth             | Description                                              |
| -------- | ---------------------------------------------- | ---------------- | -------------------------------------------------------- |
| `GET`    | [`/api/health`](health.md)                     | None             | Liveness check for the serverless runtime                |
| `GET`    | [`/api/sentry-test`](sentry-test.md)           | None             | Throws a deliberate error to verify Sentry error capture |
| `POST`   | [`/api/auth/signup`](auth-signup.md)           | None             | Registers a new user via Supabase Auth                   |
| `POST`   | [`/api/auth/login`](auth-login.md)             | None             | Authenticates a user and sets the session cookies        |
| `POST`   | [`/api/auth/refresh`](auth-refresh.md)         | Refresh cookie   | Renews the session and rotates both cookies              |
| `POST`   | [`/api/auth/logout`](auth-logout.md)           | JWT              | Revokes the caller's current session                     |
| `GET`    | [`/api/auth/me`](auth-me.md)                   | JWT              | Returns the current user, to restore the session on load |
| `POST`   | [`/api/auth/recover`](auth-recover.md)         | None             | Emails a password reset link, same answer for any email  |
| `POST`   | [`/api/auth/reset`](auth-reset.md)             | Recovery session | Sets a new password and revokes all the user's sessions  |
| `POST`   | [`/api/products`](products-create.md)          | JWT              | Creates a product for the caller, flagging a duplicate   |
| `GET`    | [`/api/products`](products-list.md)            | JWT              | Lists the caller's products, with search and pagination  |
| `GET`    | [`/api/products/:id`](products-detail.md)      | JWT              | Returns one of the caller's products, with its note      |
| `PUT`    | [`/api/products/:id`](products-update.md)      | JWT              | Replaces one of the caller's products                    |
| `DELETE` | [`/api/products/:id`](products-delete.md)      | JWT              | Deletes one of the caller's products                     |
| `GET`    | [`/api/account`](account-get.md)               | JWT              | Returns the caller's names and email                     |
| `PUT`    | [`/api/account`](account-update.md)            | JWT              | Updates the caller's first and last name                 |
| `POST`   | [`/api/account/password`](account-password.md) | JWT              | Changes the caller's password, checking the current one  |
| `DELETE` | [`/api/account`](account-delete.md)            | JWT              | Permanently deletes the caller's account and data        |
| `GET`    | [`/api/users`](users-list.md)                  | JWT              | Lists all users (admin only), with pagination            |
| `POST`   | [`/api/users`](users-create.md)                | JWT              | Creates a user account (admin only)                      |
| `GET`    | [`/api/users/:id`](users-detail.md)            | JWT              | Returns one user (admin only)                            |
| `PUT`    | [`/api/users/:id`](users-update.md)            | JWT              | Updates and blocks a user (admin only)                   |
| `DELETE` | [`/api/users/:id`](users-delete.md)            | JWT              | Permanently deletes a non-admin user (admin only)        |

## Conventions

- Request and response bodies are JSON (`Content-Type: application/json`).
- Successful responses include `"status": "ok"`. Error responses use `{ "status": "error", "message": string }` with an appropriate HTTP status code.
- Never return secrets or raw stack traces in a response.
- Protected endpoints wrap their handler with `withAuth()` from [`api/_lib/auth.ts`](../../api/_lib/auth.ts), e.g. `withMethod('GET', withAuth(handler))`. The handler receives `{ id, email, role }` as third argument. `withAuth` reads the token from the `Authorization: Bearer` header (it wins) or, if absent, from the `__Host-sb-access-token` HttpOnly cookie set by [`/api/auth/login`](auth-login.md). It answers `401` for a missing, invalid, expired or revoked token (verified with Supabase `getUser`), `429` on Supabase rate limits and `403` when the profile is `blocked`. The role is read from `profiles.role`, never from the request. Document these errors in the endpoint's doc and set **Auth** to `JWT`.
- Inside an Express app errors are not caught per handler: an uncaught error reaches the `errorHandler` of [`api/_lib/sentry.ts`](../../api/_lib/sentry.ts), which reports it to Sentry and answers the generic `500`. Errors of the body parser are the client's fault and are not reported: a malformed or oversized JSON body is a `400 { "message": "Missing or invalid request body" }` and an unsupported charset or encoding a `415`.
- A path under a domain that no route matches answers `404 { "message": "Not found" }`. Routes are case sensitive, and a wrong HTTP method on a known path is a `405` (also for `OPTIONS` and `HEAD`).
- Exception: [`/api/auth/logout`](auth-logout.md) does not use `withAuth`, so a blocked user can still revoke their session.

## Adding a new endpoint

1. Copy [`_TEMPLATE.md`](_TEMPLATE.md) to `docs/api/<name>.md`, using the same name as the file in `api/` (for a domain endpoint, `<domain>-<endpoint>`, e.g. `auth-login.md`).
2. Fill in every section: method, path, parameters, request body, response format and error cases. Write "None" for sections that don't apply instead of deleting them.
3. Add a row to the **Endpoints** table above.
4. Add the operation to [`openapi.yaml`](openapi.yaml). Tests fail when its paths differ from the ones `api/` serves, or its methods from the table above; fields and status codes are not checked, so keep them aligned by hand.
5. Ship the doc and the spec in the same PR as the endpoint. A change to the endpoint's contract must update both.
