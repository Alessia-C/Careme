# Privacy policy

The user can read the privacy policy from the signup form, the footers and the profile drawer. It always opens in a modal: there is no `/privacy` page.

|               |                                                        |
| ------------- | ------------------------------------------------------ |
| **Status**    | In progress                                            |
| **Issue**     | [#297](https://github.com/Alessia-C/Careme/issues/297) |
| **Users**     | Anonymous, logged-in user, Admin                       |
| **Pages**     | None (a modal over any page)                           |
| **Endpoints** | None                                                   |

## Behavior

- A "Privacy Policy" button (it looks like a link but it is a button, because it opens a dialog and goes nowhere) opens the modal. It is in four places:
  - the signup form, in the sentence "By creating an account you confirm that you have read the Privacy Policy." The modal keeps what the user typed in the form;
  - a footer at the bottom of the form panel of the public auth pages (`AuthLayout`: login, forgot password, reset password and the confirmation screens; not the signup form, which has the sentence instead);
  - a footer of the signed-in app (`AppLayout`);
  - a "Legal" section in the [profile drawer](profile.md).
- The modal has the title "Privacy Policy", the text (it scrolls inside the modal, and can be focused to scroll with the keyboard) and a Close button. Esc and a click outside also close it.
- When it closes, the focus goes back to the button that opened it.
- The text is a placeholder ("The full text of this policy is being prepared."): the policy is written and reviewed in the same issue and must replace it before release.

## Business rules

- There is one modal, mounted in `RootLayout`, and one store (`stores/privacyStore.ts`) that says whether it is open. It is not inside the profile drawer because a dialog inside another dialog lets its events reach the outer one.
- Opening the policy never submits or resets a form.

## Data

None.

## Security and access

- Public: it needs no session and calls no endpoint.
- A `blocked` user: not applicable (no data is read or written).

## Tests

- Unit tests: [`PrivacyPolicyModal.test.tsx`](../../src/components/PrivacyPolicyModal/PrivacyPolicyModal.test.tsx), [`PrivacyPolicyButton.test.tsx`](../../src/components/PrivacyPolicyButton/PrivacyPolicyButton.test.tsx), [`LegalFooter.test.tsx`](../../src/components/LegalFooter/LegalFooter.test.tsx), [`privacyStore.test.ts`](../../src/stores/privacyStore.test.ts), and the entry points in the tests of `SignupPage`, `AuthLayout`, `AppLayout`, `ProfileDrawer` and `RootLayout`.
- E2E tests: the accessibility scan of the open modal in [`e2e/a11y.spec.ts`](../../e2e/a11y.spec.ts).

## Open decisions

- The text of the policy and its legal review (issue #297).
- The auth pages' visual baselines include the new footer: the screenshots must be updated (`@visual` tests) where they are generated.

## Changelog

| Date       | Change                                   | PR  |
| ---------- | ---------------------------------------- | --- |
| 2026-12-30 | Modal with a placeholder text, 4 entries | TBD |
