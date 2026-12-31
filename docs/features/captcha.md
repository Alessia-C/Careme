# Captcha

A Cloudflare Turnstile security check on the login, signup and password recovery forms. The API verifies its token before calling Supabase, so automated signups, logins and reset emails are harder, and the check cannot be skipped from the browser.

|               |                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                                                          |
| **Issue**     | [#303](https://github.com/Alessia-C/Careme/issues/303)                                                                                               |
| **Users**     | Anonymous                                                                                                                                            |
| **Pages**     | `/login`, `/signup`, `/forgot-password` (see [`src/router.tsx`](../../src/router.tsx))                                                               |
| **Endpoints** | [`POST /api/auth/login`](../api/auth-login.md), [`POST /api/auth/signup`](../api/auth-signup.md), [`POST /api/auth/recover`](../api/auth-recover.md) |

## Behavior

- The page loads the Cloudflare script `https://challenges.cloudflare.com/turnstile/v0/api.js` (explicit rendering, no npm package) only on `/login`, `/signup` and `/forgot-password`, through the `Turnstile` component ([`src/components/Turnstile/Turnstile.tsx`](../../src/components/Turnstile/Turnstile.tsx)) and the `useCaptcha` hook ([`src/hooks/useCaptcha/useCaptcha.ts`](../../src/hooks/useCaptcha/useCaptcha.ts)).
- The token is sent in the body as `captchaToken`. It works once and for 300 seconds, so after every submit, whatever the outcome, the widget is reset and asks Cloudflare for a new token; the button stays disabled until it arrives. If the token expires before the submit the button is disabled again.
- `captchaToken` is verified by the API after the body validation and before Supabase. Two failures have their own message in the form (an error `Feedback`, role alert, as the other errors):
  - `400` "Captcha verification failed": "The security check did not pass. Please try again." (`captcha-failed`).
  - `503` "Captcha verification is unavailable, please try again later": "We couldn’t run the security check. Please try again in a moment." (`captcha-unavailable`). `authApi` tells it apart from the other `503` answers by the message (constants in [`shared/captcha.ts`](../../shared/captcha.ts)), so it does **not** switch the app to the [outage page](service-unavailable.md).
- If the Cloudflare script does not load, the widget reports an error, or `VITE_TURNSTILE_SITE_KEY` is not set, the form shows an error alert "Security check not available" ("Reload the page and try again.") and cannot be submitted.
- Environment: `TURNSTILE_SECRET_KEY` (server only, never prefixed with `VITE_`) and `VITE_TURNSTILE_SITE_KEY` (public). Real keys are set only in Production. Preview, Development and CI use the public Cloudflare test keys (`1x00000000000000000000AA` for the site, `1x0000000000000000000000000000000AA` for the secret): with them every non-empty token passes, so the captcha does not stop a script on a preview. Previews must be protected separately (issue [#296](https://github.com/Alessia-C/Careme/issues/296)).
- CSP ([`vercel.json`](../../vercel.json), still `Report-Only`): `https://challenges.cloudflare.com` is allowed in `script-src`, and a new `frame-src` allows only that origin.
- Privacy and cookies: Cloudflare is the only third-party service of the app. See [Privacy policy](privacy-policy.md) and [Cookies](cookies.md).
- Not affected: refresh, `GET /api/auth/me`, logout and reset do not need a token.
- The widget sits in a group named "Security check". While the form is complete but the token has not arrived, the submit button stays `aria-disabled` and its hidden description is "Waiting for the security check…" instead of "Complete the form correctly to continue.". A submit in that state is ignored without the "Validation Error" alert, because there is no field to fix.

## Business rules

- A missing, expired, used or rejected token always gets the same generic `400`, so it says nothing about which emails are registered.
- The check is fail-closed: if Cloudflare cannot be reached, times out (5 seconds), answers with an error status or with an unexpected body, or the secret is not set, the API answers `503` and does not call Supabase.
- In Production, a Cloudflare test secret (`1x`, `2x` or `3x` followed by zeros and `AA`) is treated as a missing secret: the three endpoints answer `503` and Sentry gets an error. Otherwise the captcha would accept any token without anybody noticing.
- Refresh, `GET /api/auth/me`, logout and reset do not need a token.

## Data

None. The token is not stored. The client IP (`x-vercel-forwarded-for`) is sent to Cloudflare only as a hint.

## Security and access

- The secret `TURNSTILE_SECRET_KEY` is read only in [`api/_lib/captcha.ts`](../../api/_lib/captcha.ts), never logged and never sent to the browser.
- The verification runs after the body validation and before Supabase.
- The captcha is verified only by our API: Supabase Auth's own CAPTCHA is off (one Supabase project is shared by dev, previews and production). Someone who knew the Supabase URL and anon key could call Supabase Auth directly; the anon key is not exposed by this app.
- With the test keys every non-empty token passes, so on a preview the captcha does not stop a script. Previews must be protected separately (issue [#296](https://github.com/Alessia-C/Careme/issues/296)).

## Tests

- Unit tests:
  - [`api/_lib/captcha.test.ts`](../../api/_lib/captcha.test.ts): verdicts, secret, IP, timeout, fail-closed cases, test secret refused in Production.
  - [`api/auth/_routes/login.test.ts`](../../api/auth/_routes/login.test.ts), [`signup.test.ts`](../../api/auth/_routes/signup.test.ts), [`recover.test.ts`](../../api/auth/_routes/recover.test.ts): the captcha runs after validation and before Supabase.
  - [`src/components/Turnstile/Turnstile.test.tsx`](../../src/components/Turnstile/Turnstile.test.tsx), [`src/hooks/useCaptcha/useCaptcha.test.tsx`](../../src/hooks/useCaptcha/useCaptcha.test.tsx), [`src/lib/captcha/turnstile.test.ts`](../../src/lib/captcha/turnstile.test.ts): the widget, its group name, the token state and the script loader.
  - [`LoginPage.test.tsx`](../../src/pages/LoginPage/LoginPage.test.tsx), [`SignupPage.test.tsx`](../../src/pages/SignupPage/SignupPage.test.tsx), [`ForgotPasswordPage.test.tsx`](../../src/pages/ForgotPasswordPage/ForgotPasswordPage.test.tsx): disabled button and its hint, token sent, new token after submit, the two captcha errors.
- E2E tests: [`e2e/captcha.spec.ts`](../../e2e/captcha.spec.ts): the real widget with the Cloudflare test key and the API mocked, on the three forms: button enabled by the token, token sent, new submit after a failure, captcha `503` keeps the form (no outage page), axe check. [`e2e/security-review.spec.ts`](../../e2e/security-review.spec.ts): the three endpoints without a token answer a generic `400`. [`e2e/cookies.spec.ts`](../../e2e/cookies.spec.ts): the test key sets no cookie and no storage.

## Open decisions

- What Turnstile stores with the production key is not verified: the E2E test only checks that the test key sets no cookie and no storage. To check with the real key before release.
- The keyboard and screen reader check of the widget (with a real challenge) has not been done: to do by hand.
- Supabase Auth does not check the captcha (see Security and access): to decide whether to enable it too or to keep it as an accepted risk.

## Changelog

| Date       | Change                                                                                        | PR   |
| ---------- | --------------------------------------------------------------------------------------------- | ---- |
| 2026-12-31 | Cloudflare Turnstile security check on login, signup and recover (#303)                       | #345 |
| 2026-12-31 | Hint "Waiting for the security check…", named widget group, test secret refused in Production | #345 |
