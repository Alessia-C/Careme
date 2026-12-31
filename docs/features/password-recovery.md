# Password recovery

Lets a user who forgot the password ask for a reset link by email and then set a new password from that link. The two steps use the endpoints [`/api/auth/recover`](../api/auth-recover.md) and [`/api/auth/reset`](../api/auth-reset.md).

|               |                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                              |
| **Issue**     | [#76](https://github.com/Alessia-C/Careme/issues/76)                                     |
| **Users**     | Anonymous (signed-in users are redirected to `/`)                                        |
| **Pages**     | `/forgot-password`, `/reset-password` (see [`src/router.tsx`](../../src/router.tsx))     |
| **Endpoints** | [`/api/auth/recover`](../api/auth-recover.md), [`/api/auth/reset`](../api/auth-reset.md) |

## Behavior

1. **Forgot password** (`/forgot-password`), opened from the "Forgot password?" link of the login page. The form has only the Email field. The form also holds the Turnstile security check (invisible unless Cloudflare asks for an interaction), see [Captcha](login.md#captcha). The button stays disabled until the email is valid and the security check has given a token.
2. On submit the page sends `POST /api/auth/recover` with `email` and `captchaToken`. Any `200` shows the same "Check your email" screen, whatever the email, with the sentence "If the email is registered, you will receive a link to reset your password." The `429` and network failures show the shared error message and keep the form. A captcha `400` shows "The security check did not pass. Please try again." and a captcha `503` shows "We couldn’t run the security check. Please try again in a moment." (the outage page is not shown). If the security check cannot load, the form shows the alert "Security check not available" and cannot be submitted. The reset page (`/reset-password`) has no captcha.
3. The user opens the link from the email. Supabase redirects to `/reset-password` with the tokens in the URL fragment.
4. **Reset Password** (`/reset-password`) reads `access_token` and `refresh_token` from the fragment, then removes the fragment from the address bar. The tokens stay in memory and are never stored. A new link opened in the same tab replaces the previous one and starts an empty form.
5. The form has "New Password*" and "Confirm Password*", with the same policy checklist as signup. After leaving a field with a value that is not accepted, an error message appears under it: the password policy message, or "Passwords do not match". The button stays disabled until both are valid and equal.
6. On submit the page sends `POST /api/auth/reset`. On success it goes to `/login` with a success notice ("Your password has been reset"). The user signs in again: this flow does not start a session. While a request is in progress (this step and step 2) the submit button keeps the focus and ignores further clicks, and "Cancel" does nothing, because the request cannot be taken back.
7. An unusable link (no tokens, an error from Supabase, or a `400` about the link) replaces the form with "This link is no longer valid" and a link to `/forgot-password`. When it replaces the form after a submit, the focus moves to that link.
8. Other failures show the shared messages: "Too many attempts…" for `429`, the retry message for network errors. A password equal to the current one or rejected by the policy shows the API message and keeps the form.

Shared pieces: `PasswordFields` and `AuthMessage` in `src/components/`, the `AuthLayout` frame, and `validatePassword` / the password messages from `shared/validation.ts`.

## Business rules

- The request answer never tells whether an email is registered. The captcha `400` is the same for any email, so it does not change this.
- The reset link carries the authorization: no email is read on the reset step and no current password is asked.
- A signed-in user who opens either page is redirected to `/`.
- The new password follows the signup policy (8-20 characters, uppercase, lowercase, number, special character).
- A reset revokes every session of the user (done by the API).
- The same link sets the first password of an account [created by an admin](user-create.md).
- Neither form asks for confirmation before leaving with typed values: like login and signup, they are excluded from [the unsaved changes rule](../conventions/forms.md).

## Data

None: the feature reads and writes the Supabase Auth user through the API. No table changes.

## Security and access

- The captcha is checked by `/api/auth/recover` before Supabase is called, so a request without a valid token sends no email. `/api/auth/reset` does not change: the link carries the authorization. Details, environment and CSP: [Captcha](login.md#captcha).
- The reset link's `redirectTo` is built by the server from `APP_URL` (see [`auth-recover`](../api/auth-recover.md)).
- `Referrer-Policy: no-referrer` on `/reset-password`, set in [`vercel.json`](../../vercel.json), so the tokens do not leak in the `Referer` of outgoing requests. The other security headers are in [Backend](../architecture/backend.md).
- The page removes the tokens from the URL as soon as it mounts, and never writes them to storage, the router state or the DOM. The session check (`GET /api/auth/me`) runs before the page mounts: the fragment is not part of that request.
- Sentry records URLs on its own, so [`src/lib/sentry.ts`](../../src/lib/sentry.ts) strips the fragment from breadcrumbs, the page URL and stack frames before anything is sent.
- Known limit: leaving the reset page without submitting (Cancel, closing the tab, being already signed in) does not revoke the session that the link created on Supabase. Its tokens are dropped by the page but stay valid until they expire. The API still refuses to change the password with a recovery session older than 15 minutes. Revoking it would need a change to the API.
- A `blocked` user gets a generic failure (the API answers `403`): the page does not explain why.

## Tests

- Unit tests: [`src/lib/auth/resetFragment.test.ts`](../../src/lib/auth/resetFragment.test.ts), [`src/lib/auth/authApi.test.ts`](../../src/lib/auth/authApi.test.ts), [`src/lib/sentry.test.ts`](../../src/lib/sentry.test.ts), [`src/lib/auth/passwordResetState.test.ts`](../../src/lib/auth/passwordResetState.test.ts), [`src/components/PasswordFields/PasswordFields.test.tsx`](../../src/components/PasswordFields/PasswordFields.test.tsx), [`src/components/AuthMessage/AuthMessage.test.tsx`](../../src/components/AuthMessage/AuthMessage.test.tsx), [`src/pages/ForgotPasswordPage/ForgotPasswordPage.test.tsx`](../../src/pages/ForgotPasswordPage/ForgotPasswordPage.test.tsx), [`src/pages/ResetPasswordPage/ResetPasswordPage.test.tsx`](../../src/pages/ResetPasswordPage/ResetPasswordPage.test.tsx), [`src/pages/LoginPage/LoginPage.test.tsx`](../../src/pages/LoginPage/LoginPage.test.tsx), [`src/router.test.tsx`](../../src/router.test.tsx)
- E2E tests: [`e2e/captcha.spec.ts`](../../e2e/captcha.spec.ts): the shared captcha scenarios (see [Login](login.md#tests)) on `/forgot-password`. [`e2e/password-recovery.spec.ts`](../../e2e/password-recovery.spec.ts) with the API mocked: request from the login page, new password from a link (tokens removed from the URL), unusable link.

## Open decisions

- What Turnstile stores with the production key is not verified: the E2E test only checks that the test key sets no cookie and no storage. To check with the real key before release.
- The keyboard and screen reader check of the widget (with a real challenge) has not been done: to do by hand.
- The Figma screen for Reset Password shows an Email field and an "Email not found" error. Both were left out on purpose: the reset endpoint does not use the email, and that error reveals which emails exist. Owner: product/design, to confirm.

## Changelog

| Date       | Change                                                                                                 | PR      |
| ---------- | ------------------------------------------------------------------------------------------------------ | ------- |
| 2026-11-30 | Initial implementation                                                                                 | Pending |
| 2026-12-08 | Also used by accounts created by an admin                                                              | Pending |
| 2026-12-29 | Desktop: the photo no longer makes the pages scroll; Confirm Password keeps its helper line after blur | Pending |
| 2026-12-31 | Cloudflare Turnstile security check on the request form (#303)                                         | Pending |
