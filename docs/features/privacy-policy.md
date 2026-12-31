# Privacy policy

The user can read the privacy policy from the signup form, the footers and the profile drawer. It always opens in a modal: there is no `/privacy` page.

|               |                                                        |
| ------------- | ------------------------------------------------------ |
| **Status**    | Stable                                                 |
| **Issue**     | [#297](https://github.com/Alessia-C/Careme/issues/297) |
| **Users**     | Anonymous, logged-in user, Admin                       |
| **Pages**     | None (a modal over any page)                           |
| **Endpoints** | None                                                   |

## Behavior

- A "Privacy Policy" button (it looks like a link but it is a button, because it opens a dialog and goes nowhere) opens the modal. It is in four places:
  - the signup form, in the label of the privacy checkbox, "I confirm that I have read the Privacy Policy." The modal keeps what the user typed in the form;
  - a footer at the bottom of the form panel of the public auth pages (`AuthLayout`: login, forgot password, reset password and the confirmation screens; not the signup form, which has the sentence instead);
  - a footer of the signed-in app (`AppLayout`);
  - a "Legal" section in the [profile drawer](profile.md).
- The modal has the title "Privacy Policy", the text (it scrolls inside the modal, and can be focused to scroll with the keyboard; it is a region named "Privacy Policy text") and a Close button. Esc and a click outside also close it.
- When it closes, the focus goes back to the button that opened it.
- The text is short and says four things: Careme is a study project, the limits of use (no promise of availability, data can be deleted, no health or other sensitive data, no backups) the information it collects and the cookies it uses (see [Cookies](cookies.md): no banner is needed). It has no contact and no named data controller, because it is not a commercial service. It was not reviewed by a lawyer.
- The signup checkbox is required: the "Create account" button stays disabled and the submit is refused until it is checked. The choice is not stored or sent to the API. Details in [Signup](signup.md).
- The note of a product shows a warning under it, linked to the textarea as its accessible description, ("Do not write health or other sensitive data in the note."), in the add and edit forms.

## Business rules

- The text is in `PrivacyPolicyModal.tsx` and what it says is detailed in the [personal data inventory](../legal/data-inventory.md). A test checks that the inventory lists every column of `profiles`, `products`, `security_events` and `admin_actions`; the text of the modal is only checked for the retention periods: the days it states (and the inventory's) must be those of `purge_security_events()` in the migrations. Change the rest of the text and the inventory together.
- There is one modal, mounted in `RootLayout`, and one store (`stores/privacyStore.ts`) that says whether it is open. It is not inside the profile drawer because a dialog inside another dialog lets its events reach the outer one.
- Opening the policy never submits or resets a form.

- Third party: Cloudflare Turnstile is the only third-party service of the app. Its script and iframe load from `https://challenges.cloudflare.com` only on `/login`, `/signup` and `/forgot-password`, as a security check of the forms (see [Login](login.md#captcha)), and the visitor's browser talks to Cloudflare there. The modal text and the [personal data inventory](../legal/data-inventory.md) do not mention it yet (see Open decisions). Careme sends Cloudflare the captcha token and the visitor's IP from the server (`siteverify`).

## Data

None.

## Security and access

- Public: it needs no session and calls no endpoint.
- A `blocked` user: not applicable (no data is read or written).

## Tests

- Unit tests: [`Checkbox.test.tsx`](../../src/components/Checkbox/Checkbox.test.tsx), [`data-inventory.test.ts`](../../shared/data-inventory.test.ts), the warning in [`ProductFields.test.tsx`](../../src/pages/HomePage/components/ProductFields/ProductFields.test.tsx), [`PrivacyPolicyModal.test.tsx`](../../src/components/PrivacyPolicyModal/PrivacyPolicyModal.test.tsx), [`PrivacyPolicyButton.test.tsx`](../../src/components/PrivacyPolicyButton/PrivacyPolicyButton.test.tsx), [`LegalFooter.test.tsx`](../../src/components/LegalFooter/LegalFooter.test.tsx), [`privacyStore.test.ts`](../../src/stores/privacyStore.test.ts), and the entry points in the tests of `SignupPage`, `AuthLayout`, `AppLayout`, `ProfileDrawer` and `RootLayout`.
- E2E tests: the accessibility scan of the open modal (from the signup page and from the profile drawer) and of the add product drawer, where the warning under the note is also checked as the description of the field, in [`e2e/a11y.spec.ts`](../../e2e/a11y.spec.ts).

## Open decisions

- A legal review is not planned: the policy is enough for a study project, not for a public service. Before a real release it needs a controller, a contact, a minimum age and the regions of the providers.
- Cloudflare Turnstile (#303): the policy text and the data inventory do not name Cloudflare yet, nor say what it receives from the visitor. What Cloudflare collects and what it stores in the browser with the production key is not verified: to check with the production key and Cloudflare's own notice before release.
- The auth pages' visual baselines include the new footer: the screenshots must be updated (`@visual` tests) where they are generated.

## Changelog

| Date       | Change                                    | PR      |
| ---------- | ----------------------------------------- | ------- |
| 2026-12-30 | Modal with a placeholder text, 4 entries  | #342    |
| 2026-12-30 | Policy text, data inventory, note warning | #342    |
| 2026-12-30 | Required checkbox on signup               | #342    |
| 2026-12-31 | Third party: Cloudflare Turnstile (#303)  | Pending |
