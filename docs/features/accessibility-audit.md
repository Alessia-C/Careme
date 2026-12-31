# Accessibility audit

Automated WCAG 2 A and AA scans and keyboard-only tests of the key screens, plus the checklist of what still has to be verified by hand. It exists so that a regression in accessibility fails CI, and so that the manual checks are written down.

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| **Status**    | In progress                                          |
| **Issue**     | [#92](https://github.com/Alessia-C/Careme/issues/92) |
| **Users**     | None (developers, in CI)                             |
| **Pages**     | All the screens listed below                         |
| **Endpoints** | None (the API is always mocked)                      |

## Behavior

### Automated scan

[`e2e/a11y.spec.ts`](../../e2e/a11y.spec.ts) opens each screen with mocked API responses and runs axe (`@axe-core/playwright`) with the tags `wcag2a`, `wcag2aa`, `wcag21a` and `wcag21aa`. The test fails on any `critical` or `serious` violation and prints the rule and the selectors.

| Screen or state                                                                                                         | Session |
| ----------------------------------------------------------------------------------------------------------------------- | ------- |
| Login, signup, forgot password, reset password                                                                          | none    |
| Login, signup and forgot password with the Turnstile widget loaded ([`e2e/captcha.spec.ts`](../../e2e/captcha.spec.ts)) | none    |
| Product list                                                                                                            | user    |
| Product detail drawer, product update drawer                                                                            | user    |
| Profile drawer                                                                                                          | user    |
| User list, user detail drawer                                                                                           | admin   |

### Keyboard

[`e2e/keyboard.spec.ts`](../../e2e/keyboard.spec.ts) uses only the keyboard:

- Tab order of login and signup (the order of the fields, the "Show password" buttons, the links and the submit button).
- The product detail drawer opens with Enter, the focus never reaches the page behind it, and Esc closes it and gives the focus back to "Detail".
- The product update drawer: Esc with changes opens "Unsaved changes" with "Continue editing" focused, a second Esc keeps editing, and "Discard" (reached with Shift+Tab, activated with Enter) closes the flow and gives the focus back to "Detail".
- The profile drawer and the user detail drawer open with Enter, close with Esc and give the focus back to the element that opened them.

### Already fixed before this audit

Found in the audit of the profile drawer (#77) and listed in the issue, but already fixed in the code when this audit started:

- "Save Changes" is `aria-disabled` and not `disabled` while the form is invalid (`SubmitButton`), so it can be reached with Tab and its description says why.
- The password form shows the "Validation Error" summary, like the profile form.
- "Saving…" is announced by a live region in `FormActions`.

### Captcha widget (issue [#303](https://github.com/Alessia-C/Careme/issues/303))

- The errors of the security check (`The security check did not pass…`, `We couldn’t run the security check…`, `Security check not available`) are shown with the `Feedback` component, which announces them with `role="alert"`.
- [`e2e/captcha.spec.ts`](../../e2e/captcha.spec.ts) runs the axe scan on the three pages with the real widget loaded (Cloudflare test key, token already given) and fails on any `critical` or `serious` violation. The widget is invisible in `interaction-only` mode, so a visible challenge is not scanned.

### Fixed in this audit

- Link colour on the auth pages: `--color-primary-action` instead of `--color-primary-900` (contrast about 5:1 instead of 4.3:1).
- The accessible name of the user badge starts with the visible initials ("JD, Your profile (Jane Doe)"), so voice control works (WCAG 2.5.3).
- "Delete Account" is `aria-disabled` and described while a form is open, like the other buttons of the profile.
- The profile `<dialog>` is no longer inside `<header>`.
- The masked password is named "Not shown for security" instead of "Hidden".

## Business rules

- Only `critical` and `serious` axe violations fail the tests. `moderate` and `minor` ones are not checked.
- Axe finds only part of the problems. The tests do not replace the manual checks below.
- The tests run on Chromium, Firefox and WebKit, in CI and locally. The two tab order tests are skipped in WebKit: like Safari, it does not move the focus to links and buttons with Tab, so only form controls would be reached. The Discard test focuses the button directly there.
- The mocks contain no real data.

## Data

None.

## Security and access

- No change to the API, RLS or migrations.
- `@axe-core/playwright` is a dev dependency, used only by the E2E tests. It is not part of the bundle.

## Tests

- E2E tests: [`e2e/a11y.spec.ts`](../../e2e/a11y.spec.ts), [`e2e/keyboard.spec.ts`](../../e2e/keyboard.spec.ts), [`e2e/captcha.spec.ts`](../../e2e/captcha.spec.ts) (axe with the widget)
- Unit tests of the fixes: [`UserBadge.test.tsx`](../../src/routes/AppLayout/components/UserBadge/UserBadge.test.tsx), [`DangerZoneSection.test.tsx`](../../src/routes/AppLayout/components/ProfileDrawer/components/DangerZoneSection/DangerZoneSection.test.tsx), [`AppHeader.test.tsx`](../../src/routes/AppLayout/components/AppHeader/AppHeader.test.tsx), [`ProfileDrawer.test.tsx`](../../src/routes/AppLayout/components/ProfileDrawer/ProfileDrawer.test.tsx)

## Manual checks still to do

None of these can be automated with the current tools. They are for a person.

- [ ] Tab order of every screen, by hand, including forgot password, reset password, the product list, the admin home and every drawer (the tests cover login and signup only).
- [ ] VoiceOver, NVDA and TalkBack: the success message while the focus moves to the button, the "wrong current password" announcement, and the `aria-disabled` buttons with their description.
- [ ] Tab order in Safari, with "Press Tab to highlight each item on a webpage" turned on.
- [ ] Focus after closing the profile drawer in Firefox and Safari (the keyboard test covers it in the three engines, but not with a screen reader).
- [ ] `ProductDetailDrawer`: focus after closing with "Discard" (covered by the keyboard test in the update flow).
- [ ] Zoom at 200% and 400% on the drawers and the auth pages.
- [ ] The Turnstile widget on login, signup and forgot password, by keyboard and with a screen reader, including a visible challenge (it can be forced with the Cloudflare test keys that ask for an interaction). Not done yet.
- [ ] The `moderate` and `minor` axe findings, if wanted.

## Open decisions

- Legend for the `*` of the required fields: screen readers already skip it (the field is `required`), but sighted users get no explanation. It adds text to every form: a design decision.
- X and Esc while a form is being saved do nothing without saying so, while "Cancel" and "Save" are `aria-disabled`. Fixing it needs a new prop in the shared `Dialog`, used by every drawer.
- The success message of the profile disappears after 8 seconds and cannot be read again (WCAG 2.2.1). The duration is a product choice.
- The reason why "Update" and "Change Password" do nothing is told to screen readers only. Sighted users see a greyed button with no explanation. Needs a design decision.
- The Email field of the profile is `disabled` and `readOnly`, so keyboard users skip it. Issue #77 asks for a disabled field.

## Changelog

| Date       | Change                                                            | PR      |
| ---------- | ----------------------------------------------------------------- | ------- |
| 2026-12-19 | Axe scan and keyboard tests, fixes for the first findings         | —       |
| 2026-12-31 | Axe scan with the Turnstile widget on the three auth forms (#303) | Pending |
