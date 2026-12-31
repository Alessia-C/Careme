# Security review

Checks, with direct requests to the API, that one user cannot read or change the data of another one and that the admin-only endpoints and the password reset refuse who must not use them. Each scenario is a Playwright test, so the review can be repeated after every change to the API or to the database rules.

|               |                                                                                                                                                                                                                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                                                                                                                                                                                                                 |
| **Issue**     | [#95](https://github.com/Alessia-C/Careme/issues/95)                                                                                                                                                                                                                                                        |
| **Users**     | None (developers, run by hand)                                                                                                                                                                                                                                                                              |
| **Pages**     | None                                                                                                                                                                                                                                                                                                        |
| **Endpoints** | [`/api/products/:id`](../api/products-detail.md), [`/api/users`](../api/users-list.md), [`/api/users/:id`](../api/users-detail.md), [`/api/account`](../api/account-get.md), [`/api/auth/me`](../api/auth-me.md), [`/api/auth/login`](../api/auth-login.md), [`POST /api/auth/reset`](../api/auth-reset.md) |

## Behavior

`e2e/security-review.spec.ts` logs in with two test accounts (the user A and the user B, both with role `user`) through `POST /api/auth/login` (the request carries a `captchaToken`, see below), each in its own request context so their cookies never mix, and then sends the requests that the app itself would never send. Every scenario states the answer it expects and fails if the API answers anything else.

Run it against `vercel dev` on your machine, never in CI:

```bash
E2E_BASE_URL=http://localhost:3000 SECURITY_REVIEW=1 \
  npx playwright test e2e/security-review.spec.ts --project=chromium --workers=1
```

The credentials of the two accounts are read from `SECURITY_USER_A_EMAIL`, `SECURITY_USER_A_PASSWORD`, `SECURITY_USER_B_EMAIL` and `SECURITY_USER_B_PASSWORD` (see the README table). The tests are skipped unless `E2E_BASE_URL` points to `localhost` or `127.0.0.1`, `SECURITY_REVIEW=1` and the four credentials are set, and they are always skipped when `CI` is set: a run against production or in CI by mistake is not possible. To allow a preview deployment, add its host to `ALLOWED_HOSTNAMES` in the spec after deciding that it is safe. They run on Chromium only. The tests import `test` from `@playwright/test`, not from `e2e/test.ts`, because that one aborts every `/api/*` request.

## Business rules

- Since issue [#303](https://github.com/Alessia-C/Careme/issues/303) `POST /api/auth/login` needs a `captchaToken`. The spec sends a fixed dummy token, which only works if the server runs with the public Turnstile test secret (`1x0000000000000000000000000000000AA`, the value in `.env.example`). With a real secret the login of the review would answer `400` `Captcha verification failed`.
- A scenario that is not refused as expected is a security gap: it blocks the release and gets its own issue. It is never recorded as an accepted limit.
- The review never uses the service role: it acts with the JWT of real users, like a client of the API.
- A scenario that could do damage when its check is missing is built so that the failure is visible and harmless: empty body, id of a user that does not exist, never the id of a real account.

## Data

The only write is one product, named `security-review-issue-95`, created by the user B and deleted by the user B at the end of the run. If a run is interrupted the product stays in the shared Supabase project and must be removed by hand (it is easy to find by its name). The other scenarios write nothing.

## Security and access

- The two accounts are real accounts of the shared Supabase project: keep their credentials in the shell or in `.env.local` (ignored by git), never in the repository, in a log or in an issue.
- The accounts of the spec have role `user`: the spec does not need an admin account yet. The manual run used an existing admin account, whose credentials are not recorded anywhere.
- The accounts are removed with `DELETE /api/account` when the review is finished.

## Scenarios and results

Run of 2026-12-20 against `vercel dev` (`http://localhost:3000`) on a development laptop, Chromium, `--workers=1`. The shared Supabase project was used, so the result is valid for the code of the branch and for the current database rules, not for a deployed preview or production.

| Scenario                                                                               | Expected answer                                                                 | Result        |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------- |
| `GET /api/products/:id` of a product of another user                                   | `404` `Product not found`                                                       | Pass          |
| `PUT /api/products/:id` of a product of another user                                   | `404`; the owner still sees the old values                                      | Pass          |
| `DELETE /api/products/:id` of a product of another user                                | `404`; the product is still there for the owner                                 | Pass          |
| `GET /api/users/:id` of another user, as a `user`                                      | `403` `Admin access required`                                                   | Pass          |
| `PUT /api/users/:id` of another user, as a `user`, without `status`                    | `403` (not `400`); the profile of the other user is the same                    | Pass          |
| `GET /api/users`, as a `user`                                                          | `403` `Admin access required`                                                   | Pass          |
| `POST /api/users` with an empty body, as a `user`                                      | `403` (not `400`: nothing is read or created)                                   | Pass          |
| `PUT /api/users/:id` of a missing user, as a `user`                                    | `403` (not `404`)                                                               | Pass          |
| `DELETE /api/users/:id` of a missing user, as a `user`                                 | `403` (not `404`)                                                               | Pass          |
| `POST /api/auth/reset` with a token that is not a JWT                                  | `400` `Invalid or expired link`                                                 | Pass          |
| `POST /api/auth/reset` with an expired recovery token                                  | `400` `Invalid or expired link`                                                 | Pass          |
| `POST /api/auth/reset` with a recovery token with a forged signature                   | `400` `Invalid or expired link`                                                 | Pass          |
| `POST /api/auth/reset` with a token of a normal login (`amr` password)                 | `400` `Invalid or expired link`                                                 | Pass          |
| An admin deletes another admin, `DELETE /api/users/:id`                                | `403` `Admin accounts cannot be deleted`                                        | Pass (manual) |
| An admin deletes their own account, `DELETE /api/users/:id`                            | `403` `You cannot delete your own account`                                      | Pass (manual) |
| An admin deletes their own account, `DELETE /api/account`                              | `403` `Admins cannot delete their own account`                                  | Pass (manual) |
| A user blocked by an admin uses a session opened before the block                      | `403` on every protected call                                                   | Pass (manual) |
| A user banned on Supabase logs out                                                     | `401`, cookies cleared (it was `500`, fixed in #291)                            | Pass (manual) |
| A blocked user starts a new login                                                      | `403`, no cookie                                                                | Not run       |
| `POST /api/auth/login`, `/signup` and `/recover` without `captchaToken` (valid bodies) | `400` `Captcha verification failed`, the same for the three; nothing is written | Not run       |

The rows marked "manual" were run by hand on 2026-12-29 (see "Manual run of 2026-12-29" below), not by the Playwright spec, so they are not repeatable yet.

### Manual run of 2026-12-29

Local `vercel dev` and Swagger (`npm run docs:api -- --allow-writes`), shared Supabase project, an existing admin account and a test account with role `user`.

- **Admin deletions:** the three requests above were refused with `403`. The admin account was still there afterwards.
- **User blocked through the app** (`PUT /api/users/:id` with `status: blocked`, no Supabase ban): `GET /api/users/:id` and the admin list show `blocked`. With the session opened before the block, the first protected call and every other protected call tried answered `403`, and logout answered `200`. The API does not revoke the session of a blocked user by itself: the token stays valid until it expires or the user logs out, and every endpoint refuses it meanwhile.
- **User banned by hand on Supabase** (dashboard, 1 hour): a new login answered `403`, the session opened before the ban was refused at the first protected call and answered `401` afterwards. `POST /api/auth/logout` answered `500` (Sentry: `AuthApiError: Invalid Refresh Token: User Banned`): Supabase refuses the refresh token with a `400` and the code `user_banned`, which was not in `REFRESH_TOKEN_INVALID_CODES`. Fixed in #291, with tests in `logout.test.ts` and `refresh.test.ts`: logout and refresh answer `401`. Re-run by hand after the fix: logout `401`, nothing new in Sentry.
- **Block and ban are two separate states.** The app does not ban the user on Supabase, so a user banned from the dashboard shows as `active` in the admin list. Aligning them is [#327](https://github.com/Alessia-C/Careme/issues/327).

What the results do not cover:

- The three reset tokens are built by the test (random `sub`, readable claims). The expired one proves the check on the expiry, not the behavior with a real recovery token that expired: that needs a real reset email.
- The token of a normal login is built, not the real session of a user. Trying the real one would change the password of the account if the check were missing, so it is not done without a decision.
- The manual scenarios are not in the Playwright spec: they need an admin account and an account to block, and are not repeatable until they are added.
- A new login of a user blocked through the app (no Supabase ban) was not re-run.
- Of the protected endpoints, only the ones tried by hand were checked with the session of a blocked user, not every endpoint one by one.

## Tests

- Unit tests: the API rules these scenarios check are also covered by [`api/products/_routes/`](../../api/products/_routes), [`api/users/_routes/`](../../api/users/_routes) and [`api/auth/_routes/reset.test.ts`](../../api/auth/_routes/reset.test.ts), with a mocked database. This review checks them on the real one.
- E2E tests: [`e2e/security-review.spec.ts`](../../e2e/security-review.spec.ts)

## Open decisions

- Whether to add the admin and blocked-user scenarios to the Playwright spec, which needs an admin account and an account to block in the shared project (the admin cannot be removed through the API).
- Whether a block made by an admin must also ban the user on Supabase ([#327](https://github.com/Alessia-C/Careme/issues/327)).
- Whether to try the real session of a normal login against `POST /api/auth/reset`, accepting that the password of that test account changes if the check is missing.
- Whether to allow the review on a Vercel preview (which host to add to `ALLOWED_HOSTNAMES`), and whether to ever run it on production, once the production Supabase project exists.

## Changelog

| Date       | Change                                                                                            | PR      |
| ---------- | ------------------------------------------------------------------------------------------------- | ------- |
| 2026-12-20 | Scenarios on products, users and reset token; first results                                       | #282    |
| 2026-12-29 | Manual results for admin deletion and blocked users; logout of a banned user fixed                | #291    |
| 2026-12-31 | Login with a `captchaToken`; scenario "no token = 400" on login, signup and recover (not run yet) | Pending |
