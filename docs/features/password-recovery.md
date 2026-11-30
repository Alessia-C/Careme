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

1. **Forgot password** (`/forgot-password`), opened from the "Forgot password?" link of the login page. The form has only the Email field. The button stays disabled until the email is valid.
2. On submit the page sends `POST /api/auth/recover`. Any `200` shows the same "Check your email" screen, whatever the email, with the sentence "If the email is registered, you will receive a link to reset your password." The `429` and network failures show the shared error message and keep the form.
3. The user opens the link from the email. Supabase redirects to `/reset-password` with the tokens in the URL fragment.
4. **Reset Password** (`/reset-password`) reads `access_token` and `refresh_token` from the fragment once, then removes the fragment from the address bar. The tokens stay in memory and are never stored.
5. The form has "New Password*" and "Confirm Password*", with the same policy checklist as signup. The button stays disabled until both are valid and equal.
6. On submit the page sends `POST /api/auth/reset`. On success it goes to `/login` with a success notice ("Your password has been reset"). The user signs in again: this flow does not start a session.
7. An unusable link (no tokens, an error from Supabase, or a `400` about the link) replaces the form with "This link is no longer valid" and a link to `/forgot-password`.
8. Other failures show the shared messages: "Too many attempts…" for `429`, the retry message for network errors. A password equal to the current one or rejected by the policy shows the API message and keeps the form.

Shared pieces: `PasswordFields` and `AuthMessage` in `src/components/`, the `AuthLayout` frame, and `validatePassword` / the password messages from `shared/validation.ts`.

## Business rules

- The request answer never tells whether an email is registered.
- The reset link carries the authorization: no email is read on the reset step and no current password is asked.
- A signed-in user who opens either page is redirected to `/`.
- The new password follows the signup policy (8-20 characters, uppercase, lowercase, number, special character).
- A reset revokes every session of the user (done by the API).

## Data

None: the feature reads and writes the Supabase Auth user through the API. No table changes.

## Security and access

- The reset link's `redirectTo` is built by the server from `APP_URL` (see [`auth-recover`](../api/auth-recover.md)).
- `Referrer-Policy: no-referrer` on `/reset-password`, set in [`vercel.json`](../../vercel.json), so the tokens do not leak in the `Referer` of outgoing requests.
- The tokens are removed from the URL before any other request, and they are never written to storage, the router state or the DOM.
- A `blocked` user gets a generic failure (the API answers `403`): the page does not explain why.

## Tests

- Unit tests: [`src/lib/resetFragment.test.ts`](../../src/lib/resetFragment.test.ts), [`src/lib/authApi.test.ts`](../../src/lib/authApi.test.ts), [`src/pages/ForgotPasswordPage/ForgotPasswordPage.test.tsx`](../../src/pages/ForgotPasswordPage/ForgotPasswordPage.test.tsx), [`src/pages/ResetPasswordPage/ResetPasswordPage.test.tsx`](../../src/pages/ResetPasswordPage/ResetPasswordPage.test.tsx), [`src/pages/LoginPage/LoginPage.test.tsx`](../../src/pages/LoginPage/LoginPage.test.tsx), [`src/router.test.tsx`](../../src/router.test.tsx)
- E2E tests: None yet

## Open decisions

- The Figma screen for Reset Password shows an Email field and an "Email not found" error. Both were left out on purpose: the reset endpoint does not use the email, and that error reveals which emails exist. Owner: product/design, to confirm.

## Changelog

| Date       | Change                 | PR      |
| ---------- | ---------------------- | ------- |
| 2026-11-30 | Initial implementation | Pending |
