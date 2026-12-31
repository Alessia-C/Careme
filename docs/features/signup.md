# Signup

Lets a new visitor create a Careme account with first name, last name, email and password. After a successful request the user must confirm the email address before using the account.

|               |                                                          |
| ------------- | -------------------------------------------------------- |
| **Status**    | In progress                                              |
| **Issue**     | [#57](https://github.com/Alessia-C/Careme/issues/57)     |
| **Users**     | Anonymous                                                |
| **Pages**     | `/signup` (see [`src/router.tsx`](../../src/router.tsx)) |
| **Endpoints** | [`POST /api/auth/signup`](../api/auth-signup.md)         |

## Behavior

1. The user opens `/signup`. The page has a form panel with the Careme logo and a decorative image panel (empty `alt`). The document title is "Sign up – Careme" and the heading is "Create your account".
2. The form has five fields: First Name\*, Last Name\*, Email\*, Password\*, Confirm Password\*. The password fields have a show/hide toggle. Below the button there is a "Log in" link to `/login`.
3. Validation:
   - First name, last name and email show an inline error only after the field has been blurred (touched): "First name is required", "Last name is required", "Enter a valid email address". The form does not check the 50 character limit of the names: the API does, and a longer name makes the submit fail.
   - The password checklist (minimum 8 characters, maximum 20 characters, 1 uppercase letter, 1 lowercase letter, 1 number, 1 special character) is visible only while the Password field has focus. After the field is blurred the checklist disappears and, while the password does not meet the policy, the field is marked invalid with the policy message from [`shared/validation.ts`](../../shared/validation.ts) under it.
   - Confirm Password shows a single "Passwords match" requirement, visible only while that field has focus; after blur, while the value differs from Password, the field is marked invalid with "Passwords do not match" under it. It only checks that the value is not empty and equal to Password. It does not re-check the password policy. The line under the field is always reserved: when the requirement disappears on blur, the button below does not move (otherwise a click on it right after typing the confirmation could be lost).
     Above the button there is a required checkbox, "I confirm that I have read the Privacy Policy.": Clicking the text of the sentence toggles the checkbox (not the button inside it). "Privacy Policy" is a button that opens the [privacy policy](privacy-policy.md) in a modal, without losing what was typed. While the checkbox is unchecked the button stays disabled and the submit is refused. The sentence ends with an asterisk, like the labels of the other required fields. After the user leaves the checkbox unchecked, or sends the form without having reached it, it shows "You need to accept the Privacy Policy to create an account." The error is announced to screen readers (`role="alert"`). The choice is not sent to the API.
4. Below the privacy checkbox the form holds the Turnstile security check (invisible unless Cloudflare asks for an interaction), see [Captcha](captcha.md). The "Create account" button is disabled until every field is valid: non-blank first name, last name and email in a valid format, a password that satisfies the policy, and a confirmation equal to the password, and until the security check has given a token.
5. On submit the page sends `POST /api/auth/signup` with `firstName`, `lastName`, `email`, `password` and `captchaToken`. While the request is in progress the button is disabled and its label is "Creating account…". A second submit is ignored.
6. On success (`201`) the form is replaced by a "check your email" screen: heading "Account created successfully!" and the text "Welcome to Careme! Please check your email for confirmation." The document title becomes "Account created – Careme" and focus moves to the heading so screen reader users hear the result. Supabase email confirmation is enabled, so the user is not logged in automatically and no session is created. The screen has no link or button.
7. On failure the form stays on screen with the entered values and an error `Feedback` (role alert) titled "Something went wrong" above the fields. The button is enabled again so the user can retry:
   - `429`: "Too many attempts. Please wait a moment and try again."
   - captcha `400`: "The security check did not pass. Please try again."
   - captcha `503`: "We couldn’t run the security check. Please try again in a moment." (the outage page is not shown)
   - if the security check cannot load, the form shows the alert "Security check not available" and cannot be submitted.
   - any other non-2xx status, or a network error: "We couldn’t complete your request. Please try again."

## Business rules

- Error messages are always generic and never say whether an email is already registered (anti-enumeration). The API answers a duplicate email with the same generic `400` as other failures, so the UI cannot tell them apart and shows no link to reset the password.
- The only errors with their own message are the rate limit (`429`) and the two captcha failures.
- The password policy is defined once in [`shared/validation.ts`](../../shared/validation.ts) and used by both the checklist and the API.
- The client check is a convenience: the API enforces the same rules server-side. It is also stricter on the names: at most 50 characters after trimming and no NUL character.
- After signup the user has no session. The account becomes usable only after the email is confirmed.
- `role` and `status` are never sent by the form.

## Data

The page reads and writes no table directly. The API creates the Supabase Auth user, and the `handle_new_user` trigger creates the matching `profiles` row from `first_name` and `last_name` (see [`docs/api/auth-signup.md`](../api/auth-signup.md)). The frontend never talks to Supabase directly: the request goes through [`src/lib/auth/authApi.ts`](../../src/lib/auth/authApi.ts), whose `signup()` returns `{ ok: true }` or `{ ok: false, reason: 'rate-limited' | 'failed' | 'captcha-failed' | 'captcha-unavailable' }`.

## Security and access

- The route is public. There is no redirect for a user who is already logged in.
- The form does not read or store the password anywhere except in component state, and it is sent only in the request body.
- A `blocked` user cannot exist yet at signup: new profiles always get the default `active` status and `user` role, set by the database and not by the request.
- The captcha token is checked by the API before Supabase is called, so a request without a valid token never creates a user or sends an email. Details, environment and CSP: [Captcha](captcha.md).
- Nothing privileged is writable from this feature: the API ignores any field other than the five above (the four user fields and `captchaToken`).

## Tests

- Unit tests:
  - [`src/pages/SignupPage/SignupPage.test.tsx`](../../src/pages/SignupPage/SignupPage.test.tsx): form and login link, button disabled/enabled, inline errors after blur, checklist shown only after focus, weak password and mismatched confirmation block the button, request payload and check-email screen with focus on the heading, progress state, generic error, rate-limit message, network failure and retry.
  - [`src/hooks/useForm/useForm.test.ts`](../../src/hooks/useForm/useForm.test.ts) and [`src/components/ValidatedInput/ValidatedInput.test.tsx`](../../src/components/ValidatedInput/ValidatedInput.test.tsx): the generic form hook (errors only after blur, validators that depend on other fields, overall validity) and the input bound to it.
  - [`src/components/AuthLayout/AuthLayout.test.tsx`](../../src/components/AuthLayout/AuthLayout.test.tsx): children, decorative photo, logo/heading/description/title from `info`, and `headingRef` receiving focus.
  - [`src/components/PasswordFields/PasswordFields.test.tsx`](../../src/components/PasswordFields/PasswordFields.test.tsx) and [`src/components/FormField/FormField.test.tsx`](../../src/components/FormField/FormField.test.tsx): the room under Confirm Password is kept after blur (`reserveHelperSpace`).
  - [`src/lib/auth/authApi.test.ts`](../../src/lib/auth/authApi.test.ts): sends the four fields and `captchaToken` as JSON, maps the two captcha answers to `captcha-failed` and `captcha-unavailable`, maps `201` to ok, `429` to `rate-limited`, network error to `failed`.
  - [`src/router.test.tsx`](../../src/router.test.tsx): `/signup` is served without authentication and shows "Create your account".
- E2E tests: [`e2e/captcha.spec.ts`](../../e2e/captcha.spec.ts): the shared captcha scenarios (see [Captcha](captcha.md#tests)) on `/signup`. [`e2e/signup.spec.ts`](../../e2e/signup.spec.ts) with the API mocked via `page.route`: successful signup shows the check-email screen, a `400` shows the generic error. [`e2e/auth-layout.spec.ts`](../../e2e/auth-layout.spec.ts) checks that `/login` and `/signup` do not scroll at 1826×867 (Chromium, Firefox, WebKit). These tests have not been run locally because the Playwright browsers are not installed; they run in CI.

## Open decisions

- What Turnstile stores with the production key is not verified: the E2E test only checks that the test key sets no cookie and no storage. To check with the real key before release.
- The keyboard and screen reader check of the widget (with a real challenge) has not been done: to do by hand.
- Out of scope and still to be decided: what a logged-in user should see when opening `/signup` (no redirect today), and the prompt shown on the dashboard.
- The signup screens do not link to the [password recovery](password-recovery.md) flow.
- Whether the check-email screen should offer a way to resend the confirmation email is not defined in the code.
- Visual behavior (layout of the two panels; at 900px wide and below the photo becomes a backdrop and the form a frosted card, as in the mobile design) is defined only in [`SignupForm.module.css`](../../src/pages/SignupPage/components/SignupForm/SignupForm.module.css) and [`AuthLayout.module.css`](../../src/components/AuthLayout/AuthLayout.module.css). Only the desktop page height is covered by an automated test (`e2e/auth-layout.spec.ts`).

## Changelog

| Date       | Change                                                                                                | PR      |
| ---------- | ----------------------------------------------------------------------------------------------------- | ------- |
| 2026-10-25 | Initial implementation                                                                                | TBD     |
| 2026-11-26 | API: names limited to 50 characters, NUL characters refused; the form is unchanged                    | TBD     |
| 2026-11-30 | Error message under the password fields after blur                                                    | Pending |
| 2026-12-29 | Desktop: the photo no longer makes the page scroll; Confirm Password keeps its helper line after blur | Pending |
| 2026-12-30 | Required privacy checkbox with a button that opens the privacy policy modal (#297)                    | #342    |
| 2026-12-31 | Cloudflare Turnstile security check on the form (#303)                                                | Pending |
| 2026-12-31 | Over the account limit the API answers the generic error of a duplicate email (#304)                  | Pending |
