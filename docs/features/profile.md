# Profile

Lets a logged-in user see and change their first and last name and their password from a drawer opened from the header. From the danger zone the user can [delete the account](delete-account.md).

|               |                                                                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                                                                                |
| **Issue**     | [#77](https://github.com/Alessia-C/Careme/issues/77)                                                                                                                       |
| **Users**     | Logged-in user                                                                                                                                                             |
| **Pages**     | None: a drawer of every protected page, with no route of its own ([`ProfileDrawer`](../../src/routes/AppLayout/components/ProfileDrawer/ProfileDrawer.tsx), in the header) |
| **Endpoints** | [`GET /api/account`](../api/account-get.md), [`PUT /api/account`](../api/account-update.md), [`POST /api/account/password`](../api/account-password.md)                    |

## Behavior

1. The user presses the [user badge](user-badge.md) in the header. The drawer "Your Profile" opens and asks `GET /api/account` (only then, not on every page load). While it loads it shows "Loading profile…". If the request fails (after one retry) it shows "Something went wrong" and the text "We couldn't load your profile data. Please try again later.", without a retry button.
2. **View mode**, three sections:
   - Personal Information: first name, last name, email, and an "Update" button.
   - Security: a masked password (`••••••••`, only a placeholder: the real password is never known) and a "Change Password" button. The mask is named "Not shown for security" for screen readers.
   - Danger zone (it has a heading for screen readers, not drawn, as the design has none): the warning "This action is permanent and cannot be undone…", always visible, and a "Delete Account" button.
3. **Update**: first and last name become editable and get the focus; the email stays disabled. "Save Changes" is disabled while a name is empty or longer than 50 characters, and the error of a field shows under it once the user leaves it. "Save Changes" saves, goes back to view mode with "Profile updated successfully", and updates the names in the header badge. "Cancel" goes back to view mode.
4. **Change Password**: Current Password, New Password and Confirm Password, each with a show/hide button named after its field ("Show current password", "Show new password", "Show confirm password"). The new password has a live checklist of the policy. If it is the same as the current one, the field shows "The new password must be different from the current one" once the user leaves it. "Save Changes" stays disabled until the new password meets the policy, is different from the current one and the confirmation matches. On success the form is emptied, the section goes back to view mode with "Password updated successfully", and the user stays signed in. A wrong current password shows "Current password is incorrect" on its field, and the live region of the drawer says it to screen readers. "Cancel" goes back to view mode.
5. Only one form can be open. While Personal Information is being edited, "Change Password" does nothing; while the password form is open, "Update" does nothing. These two buttons are `aria-disabled` and look disabled: they stay reachable with the keyboard and a text only for screen readers says why ("Save or cancel your profile changes to change your password.", "Finish or cancel the password change to edit your profile."). "Delete Account" is `aria-disabled` too in both cases, described by "Save or cancel your changes to delete your account.".
6. A server error (or a `429`) shows a message in the section, and what the user typed stays. An error in one section never clears the other.
7. The confirmations ("Profile updated successfully", "Password updated successfully") disappear by themselves after 8 seconds, or when the form is opened again. Errors do not: they stay until the user sends again or leaves. Each confirmation is said to screen readers by a live region that is always in the drawer, and its box is hidden from assistive technology, so it is announced once.
8. "Delete Account" opens the confirmation of [Delete account](delete-account.md). It is `aria-disabled` for admins, with a note that says why, because the endpoint refuses them.
9. With unsaved changes, every way of leaving asks first: Cancel, the X, Esc, and navigation inside the app ([forms convention](../conventions/forms.md)). A click outside the drawer does not close it. Saved forms and untouched ones leave without asking.

## Business rules

- The names follow the API: required, 1–50 characters after trimming, no NUL character ([`profileForm.ts`](../../src/lib/account/profileForm.ts) mirrors [`shared/validation.ts`](../../shared/validation.ts)).
- The new password must differ from the current one. The form checks it before sending (the API checks it too, with the same message); a password that also breaks the policy gets the checklist first.
- The new password follows the signup policy: 8–20 characters with an uppercase letter, a lowercase letter, a number and a special character. The current password is not held to it.
- Passwords are never trimmed and are emptied from the page after a successful change.
- The frontend sends only the two names (never `email`, `role` or `status`).
- After a successful password change, the app stores the new expiry of the session and tells the other tabs, as a [session renewal](session-renewal.md) does. Before sending, it cancels the requests still on their way (see Open decisions).

## Data

No new table or migration. See [Account](account.md) and [Change password](change-password.md). The account is cached under the query key `['account']`; after a save the answer of the `PUT` is written there, so it is not asked again.

## Security and access

- Only the user's own data is read or written: the account is always the one of the session.
- A `403` (blocked account) on any of the three calls ends the session like a `401`.
- The role of the user is read from the auth store only to disable "Delete Account" for admins; the API and RLS stay the ones that decide.
- The typed passwords do not stay in the page: they are emptied after a successful change, when the password form is cancelled, and when the drawer is closed or the user leaves the page with Discard (the drawer is in every page, closed, so nothing would clear them otherwise).
- The frontend never talks to Supabase: everything goes through `/api/account` and React Query.

## Tests

- Unit tests:
  - [`src/lib/account/accountApi.test.ts`](../../src/lib/account/accountApi.test.ts), [`src/lib/account/profileForm.test.ts`](../../src/lib/account/profileForm.test.ts), [`src/stores/authStore.test.ts`](../../src/stores/authStore.test.ts)
  - Hooks: [`useAccount`](../../src/hooks/useAccount/useAccount.test.tsx), [`useProfileEditor`](../../src/hooks/useProfileEditor/useProfileEditor.test.tsx), [`usePasswordEditor`](../../src/hooks/usePasswordEditor/usePasswordEditor.test.tsx), [`useFocusAfterEdit`](../../src/hooks/useFocusAfterEdit/useFocusAfterEdit.test.tsx), [`useTimedFlag`](../../src/hooks/useTimedFlag/useTimedFlag.test.ts), [`focusOnMount`](../../src/lib/focusOnMount.test.ts)
  - Components: [`ProfileDrawer`](../../src/routes/AppLayout/components/ProfileDrawer/ProfileDrawer.test.tsx), its [`DangerZoneSection`](../../src/routes/AppLayout/components/ProfileDrawer/components/DangerZoneSection/DangerZoneSection.test.tsx) and [`FormActions`](../../src/components/FormActions/FormActions.test.tsx) (shared with `DrawerForm`), [`PasswordFields`](../../src/components/PasswordFields/PasswordFields.test.tsx), [`UserBadge`](../../src/routes/AppLayout/components/UserBadge/UserBadge.test.tsx), [`AppHeader`](../../src/routes/AppLayout/components/AppHeader/AppHeader.test.tsx)
- E2E tests: [`e2e/profile.spec.ts`](../../e2e/profile.spec.ts): the profile is asked only when opened, load error, name saved and badge updated, empty name refused, password button reason, Unsaved changes with focus back on the badge, password changed, wrong current password, new password equal to the current one, show/hide buttons, account deletion (confirm, cancel, Escape while deleting, failure and retry), and the badge initials on a phone (375px).

## Open decisions

- **401 after the password change:** the API replaces the cookies, so a request on its way with the old ones can get a `401` and end the new session. While the change is sent, the drawer cancels the pending queries of this tab (and asks again only those, afterwards) and pauses the session renewal timer (`isRefreshPaused` in the auth store, read by `useSessionRefresh`). It does not cover the other tabs, a mutation already on its way, or a renewal already sent. A renewal sent with the old refresh token (by this tab before the change, or by another tab) is refused, and that answer [clears the cookies](../api/auth-refresh.md), the new ones included if it arrives last: every tab then ends at the login. None of it is tested against the real API. The complete fix, which retries a request that gets a `401` right after the session changed instead of logging out, is not built.
- **No timeout on the change:** if its request never answers, the renewal timer stays paused, and with it the logout of an idle user at the expiry (the server still refuses the expired token). A timeout was not added: the page would report a failure for a password that may have changed.
- The checklist shows all the real policy rules (including the lowercase letter and the 20 characters maximum), which the Figma frame does not list.

## Changelog

| Date       | Change                                                                                  | PR   |
| ---------- | --------------------------------------------------------------------------------------- | ---- |
| 2026-12-01 | Initial implementation                                                                  | TBD  |
| 2026-12-05 | Account deletion (#78)                                                                  | TBD  |
| 2026-12-19 | "Delete Account" is `aria-disabled` and described; the password mask has a clearer name | #279 |
