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

`e2e/security-review.spec.ts` logs in with two test accounts (the user A and the user B, both with role `user`) through `POST /api/auth/login`, each in its own request context so their cookies never mix, and then sends the requests that the app itself would never send. Every scenario states the answer it expects and fails if the API answers anything else.

Run it against `vercel dev` on your machine, never in CI:

```bash
E2E_BASE_URL=http://localhost:3000 SECURITY_REVIEW=1 \
  npx playwright test e2e/security-review.spec.ts --project=chromium --workers=1
```

The credentials of the two accounts are read from `SECURITY_USER_A_EMAIL`, `SECURITY_USER_A_PASSWORD`, `SECURITY_USER_B_EMAIL` and `SECURITY_USER_B_PASSWORD` (see the README table). The tests are skipped unless `E2E_BASE_URL` points to `localhost` or `127.0.0.1`, `SECURITY_REVIEW=1` and the four credentials are set, and they are always skipped when `CI` is set: a run against production or in CI by mistake is not possible. To allow a preview deployment, add its host to `ALLOWED_HOSTNAMES` in the spec after deciding that it is safe. They run on Chromium only. The tests import `test` from `@playwright/test`, not from `e2e/test.ts`, because that one aborts every `/api/*` request.

## Business rules

- A scenario that is not refused as expected is a security gap: it blocks the release and gets its own issue. It is never recorded as an accepted limit.
- The review never uses the service role: it acts with the JWT of real users, like a client of the API.
- A scenario that could do damage when its check is missing is built so that the failure is visible and harmless: empty body, id of a user that does not exist, never the id of a real account.

## Data

The only write is one product, named `security-review-issue-95`, created by the user B and deleted by the user B at the end of the run. If a run is interrupted the product stays in the shared Supabase project and must be removed by hand (it is easy to find by its name). The other scenarios write nothing.

## Security and access

- The two accounts are real accounts of the shared Supabase project: keep their credentials in the shell or in `.env.local` (ignored by git), never in the repository, in a log or in an issue.
- The accounts have role `user`: the review does not need an admin account yet.
- The accounts are removed with `DELETE /api/account` when the review is finished.

## Scenarios and results

Run of 2026-12-20 against `vercel dev` (`http://localhost:3000`) on a development laptop, Chromium, `--workers=1`. The shared Supabase project was used, so the result is valid for the code of the branch and for the current database rules, not for a deployed preview or production.

| Scenario                                                               | Expected answer                                              | Result  |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ | ------- |
| `GET /api/products/:id` of a product of another user                   | `404` `Product not found`                                    | Pass    |
| `PUT /api/products/:id` of a product of another user                   | `404`; the owner still sees the old values                   | Pass    |
| `DELETE /api/products/:id` of a product of another user                | `404`; the product is still there for the owner              | Pass    |
| `GET /api/users/:id` of another user, as a `user`                      | `403` `Admin access required`                                | Pass    |
| `PUT /api/users/:id` of another user, as a `user`, without `status`    | `403` (not `400`); the profile of the other user is the same | Pass    |
| `GET /api/users`, as a `user`                                          | `403` `Admin access required`                                | Pass    |
| `POST /api/users` with an empty body, as a `user`                      | `403` (not `400`: nothing is read or created)                | Pass    |
| `PUT /api/users/:id` of a missing user, as a `user`                    | `403` (not `404`)                                            | Pass    |
| `DELETE /api/users/:id` of a missing user, as a `user`                 | `403` (not `404`)                                            | Pass    |
| `POST /api/auth/reset` with a token that is not a JWT                  | `400` `Invalid or expired link`                              | Pass    |
| `POST /api/auth/reset` with an expired recovery token                  | `400` `Invalid or expired link`                              | Pass    |
| `POST /api/auth/reset` with a recovery token with a forged signature   | `400` `Invalid or expired link`                              | Pass    |
| `POST /api/auth/reset` with a token of a normal login (`amr` password) | `400` `Invalid or expired link`                              | Pass    |
| An admin deletes their own account                                     | Refused                                                      | Not run |
| A blocked user logs in, or uses a session opened before the block      | Refused                                                      | Not run |

What the results do not cover:

- The three reset tokens are built by the test (random `sub`, readable claims). The expired one proves the check on the expiry, not the behavior with a real recovery token that expired: that needs a real reset email.
- The token of a normal login is built, not the real session of a user. Trying the real one would change the password of the account if the check were missing, so it is not done without a decision.
- The two "Not run" scenarios need an admin account and an account to block in the shared project, which are not approved yet. Until they run, the review is not complete.

## Tests

- Unit tests: the API rules these scenarios check are also covered by [`api/products/_routes/`](../../api/products/_routes), [`api/users/_routes/`](../../api/users/_routes) and [`api/auth/_routes/reset.test.ts`](../../api/auth/_routes/reset.test.ts), with a mocked database. This review checks them on the real one.
- E2E tests: [`e2e/security-review.spec.ts`](../../e2e/security-review.spec.ts)

## Open decisions

- Whether to create an admin account and an account to block in the shared project, to run the two scenarios that are not run yet.
- Whether to try the real session of a normal login against `POST /api/auth/reset`, accepting that the password of that test account changes if the check is missing.
- Whether to allow the review on a Vercel preview (which host to add to `ALLOWED_HOSTNAMES`), and whether to ever run it on production, once the production Supabase project exists.

## Changelog

| Date       | Change                                                      | PR      |
| ---------- | ----------------------------------------------------------- | ------- |
| 2026-12-20 | Scenarios on products, users and reset token; first results | Pending |
