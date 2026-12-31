# Login

Lets an existing user sign in to Careme with email and password. The session is kept in an HttpOnly cookie set by the API, so the page's JavaScript never sees the token.

|               |                                                         |
| ------------- | ------------------------------------------------------- |
| **Status**    | In progress                                             |
| **Issue**     | [#58](https://github.com/Alessia-C/Careme/issues/58)    |
| **Users**     | Anonymous                                               |
| **Pages**     | `/login` (see [`src/router.tsx`](../../src/router.tsx)) |
| **Endpoints** | [`POST /api/auth/login`](../api/auth-login.md)          |

## Behavior

1. The user opens `/login`, directly or because [`ProtectedRoute`](../../src/routes/ProtectedRoute/ProtectedRoute.tsx) redirected them there from a protected page (the URL then carries `?next=<original path>`). The page uses the same layout as the signup page. The document title is "Login – Careme" and the heading is "Sign in to your account".
2. The form has two fields: Email\* and Password\* (with a show/hide toggle). Below them there are:
   - the Turnstile security check, see [Captcha](#captcha);
   - a "Forgot password?" link to `/forgot-password` (see [Password recovery](password-recovery.md));
   - the "Sign in" button;
   - the text "You don’t have an account?" with a "Go to the registration" link to `/signup`.
3. Validation:
   - Email shows "Enter a valid email address" only after the field has been blurred. It uses the same email check as signup.
   - Password only has to be non-empty. The signup password policy is not applied and no requirements checklist is shown; an empty password is marked as invalid after blur.
4. The "Sign in" button is disabled until the email is valid, the password is not empty and the security check has given a token.
5. On submit the page sends `POST /api/auth/login` with `email`, `password` and `captchaToken`. While the request is in progress the button is disabled and its label is "Signing in…". A second submit is ignored.
6. On success the user (`id`, `email`) and the role from the response are stored in the in-memory auth store, and the app navigates (history entry replaced, so Back does not return to the form) to the `next` path, or to `/` when `next` is missing or not a safe path.
7. On failure the form stays on screen with the entered values and an error `Feedback` (role alert) titled "Something went wrong" above the fields. The button is enabled again so the user can retry:
   - `400` or `403`: "Invalid email or password."
   - `429`: "Too many attempts. Please wait a moment and try again."
   - captcha `400`: "The security check did not pass. Please try again."
   - captcha `503`: "We couldn’t run the security check. Please try again in a moment." (the outage page is not shown)
   - any other non-2xx status, a network error, or a `200` whose body does not contain a valid user and role: "We couldn’t complete your request. Please try again."
8. If the auth store already holds a session when `/login` renders, the user is redirected to `/` (history entry replaced) without seeing the form.
9. After a [logout](logout.md) (also one done in another tab) the user arrives with a navigation state `{ signedOut: true, confirmed: boolean }`. The page moves the keyboard focus to the `h1` and shows a `Feedback` above the form, read together with the title through `aria-describedby` on the `h1`:
   - `confirmed: true` (or missing): info "You have been signed out", which disappears after 8 seconds;
   - `confirmed: false` (the request did not reach the server): error (role alert) "We couldn't confirm the sign out", with the description "Your session may still be active on this device. Close this browser window, or sign in and sign out again.", with no timer;
   - `{ signedOut: true, deleted: true }`, after the [account was deleted](delete-account.md): success "Your account has been deleted", which disappears after 8 seconds.

   All of them have a close button (`aria-label="Close message"`). Closing a message moves the focus to the `h1`; the message comes after the form in the DOM so the tab order matches the visual order. Without that state (direct visit, redirect from a protected page) nothing is shown, the focus is not moved and the `h1` has no `aria-describedby`. The state lives in the history entry, not in the URL; the page clears it through the router right after the first render, so a reload does not show the message again. See [Logout](logout.md).

10. After a [password reset](password-recovery.md) the user arrives with a navigation state `{ passwordReset: true }`. The page handles it like the logout messages above (focus on the `h1`, state cleared, close button) and shows a success `Feedback` "Your password has been reset", "Log in with your new password.", which stays until closed.

## Business rules

- Wrong credentials (`400`) and blocked or unconfirmed accounts (`403`) show the same generic message, so the UI never reveals whether an email is registered or what state the account is in.
- The only errors with their own message are the rate limit (`429`), the two captcha failures and the generic "try again" message for network or server failures.
- After login the user is sent to `next` only if it is an internal path: it must start with `/` and must not start with `//` or `/\`. Anything else (another origin, protocol-relative URL) is ignored and the user goes to `/`. This avoids an open redirect. The rule lives in [`src/lib/auth/redirect.ts`](../../src/lib/auth/redirect.ts) (`getSafeNextPath`).
- The role returned by the API is only a hint for the UI. Authorization is always enforced by the API and RLS.
- After a page reload the session is restored from the cookie before the page renders: see [Session restore](session-restore.md). If that check fails, `/login` shows an error message.

## Data

The page reads and writes no table directly. The API authenticates through Supabase Auth, checks the profile status with `is_active()` and reads `profiles.role` (see [`docs/api/auth-login.md`](../api/auth-login.md)). The frontend never talks to Supabase directly: the request goes through [`src/lib/auth/authApi.ts`](../../src/lib/auth/authApi.ts), whose `login()` returns `{ ok: true, user: { id, email }, role }` or `{ ok: false, reason: 'invalid-credentials' | 'rate-limited' | 'failed' | 'captcha-failed' | 'captcha-unavailable' }`. The captcha `400` is checked before the generic `400`, so it is not shown as "Invalid email or password".

The access token is stored by the browser in the `__Host-sb-access-token` cookie (`HttpOnly`, `Secure` except under `vercel dev`, `SameSite=Strict`, `Path=/`, `Max-Age` equal to the token's `expires_in`). The refresh token is stored in the `__Secure-sb-refresh-token` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, no `Max-Age`: a session cookie) and never exposed to scripts; see [Session renewal](session-renewal.md). The login response also returns `expires_at`, kept in the store. The in-memory auth store ([`src/stores/authStore.ts`](../../src/stores/authStore.ts)) keeps only the user and the role.

## Security and access

- The route is public.
- The token is in an HttpOnly cookie, so scripts (and any XSS) cannot read it. `SameSite=Strict` is the CSRF protection: the browser does not send the cookie on cross-site requests.
- The password is held only in component state and sent only in the request body.
- A `blocked` user cannot log in: the API answers `403` and sets no cookie. The UI shows the same generic message as for wrong credentials.
- The captcha slows down automated guessing of passwords; it does not replace Supabase's rate limit.
- Nothing privileged is writable from this feature: the form sends only `email`, `password` and `captchaToken`.

## Tests

- Unit tests:
  - [`src/pages/LoginPage/LoginPage.test.tsx`](../../src/pages/LoginPage/LoginPage.test.tsx): form and signup link, "Forgot password?" link, button disabled/enabled, no signup password policy, inline errors after blur, request and session stored, `next` honored, external `next` ignored, redirect when already authenticated, signed-out message and focus after a logout (and none on a normal visit), close button, `aria-describedby`, unconfirmed alert without timer, password reset notice, progress state, rate-limit message, network failure and retry.
  - [`src/components/Turnstile/Turnstile.test.tsx`](../../src/components/Turnstile/Turnstile.test.tsx), [`src/hooks/useCaptcha/useCaptcha.test.tsx`](../../src/hooks/useCaptcha/useCaptcha.test.tsx): the widget and the token state; the login tests cover the disabled button without a token, the token in the request and the two captcha errors.
  - [`src/lib/auth/redirect.test.ts`](../../src/lib/auth/redirect.test.ts): `getSafeNextPath` with internal and unsafe paths.
  - [`src/lib/auth/authApi.test.ts`](../../src/lib/auth/authApi.test.ts): `login()` status mapping and response validation.
  - [`src/router.test.tsx`](../../src/router.test.tsx): unauthenticated access to a protected page redirects to `/login?next=...`.
  - [`api/auth/login.test.ts`](../../api/auth/login.test.ts) and [`api/_lib/auth.test.ts`](../../api/_lib/auth.test.ts): the cookie, the body without tokens, and `withAuth` accepting the cookie.
- E2E tests: [`e2e/captcha.spec.ts`](../../e2e/captcha.spec.ts) (shared with signup and recovery): real widget with the Cloudflare test key and the API mocked; button enabled by the token, token sent, new submit after a failure, captcha `503` keeps the form (no outage page), axe check. [`e2e/security-review.spec.ts`](../../e2e/security-review.spec.ts): `POST /api/auth/login` without a token is a generic `400`.

## Open decisions

- What Turnstile stores with the production key is not verified: the E2E test only checks that the test key sets no cookie and no storage. To check with the real key before release.
- The keyboard and screen reader check of the widget (with a real challenge) has not been done: to do by hand.
- Out of scope, planned for later issues: handling of `401` responses from other endpoints in the client.
- Whether the user should get a specific message for an unconfirmed email (today the `403` is shown as the generic invalid-credentials message) is not defined in the code.

## Captcha

Shared by login, signup and password recovery (issue [#303](https://github.com/Alessia-C/Careme/issues/303)).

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

## Changelog

| Date       | Change                                                                       | PR      |
| ---------- | ---------------------------------------------------------------------------- | ------- |
| 2026-10-25 | Initial implementation                                                       | TBD     |
| 2026-11-30 | "Forgot password?" links to the recovery page; notice after a password reset | Pending |
| 2026-12-29 | Desktop: the photo no longer makes the page scroll (shared `AuthLayout`)     | Pending |
| 2026-12-31 | Cloudflare Turnstile security check on the form (#303)                       | Pending |
