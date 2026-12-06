# Forms

Moved from CLAUDE.md. Read it when building or changing any form with user input (except the public auth forms: login, signup, forgot password and reset password).

- Forms (create/edit drawers and any form that holds user input, except the public auth forms: login, signup, forgot password and reset password): when the user has unsaved changes (a value differs from its initial one), every way of leaving asks first.
  - Closing the form (Cancel, X, Esc, backdrop) opens the shared "Unsaved changes" modal (`role="alertdialog"`, Figma node 185:3099) with "Discard" and "Continue editing".
  - In-app navigation (Back/Forward, links, logout) is blocked with `useBlocker` and shows the same modal.
  - Logout is blocked only where it can be reached: a modal drawer makes the header inert, so there closing the drawer is what asks (see [Add product](../features/add-product.md)).
  - Reload or tab close uses the native `beforeunload` prompt, registered only while the form is dirty.
  - Session expiry/401 redirects are never blocked.
  - A form with no changes, or one just submitted successfully, leaves without asking.
  - Reuse the one shared confirmation component and the dirty tracking of `useForm`: do not reimplement them per form.
  - Every form issue lists these cases in its acceptance criteria.
- Identifiers: the main components of a form carry a `data-testid` in kebab-case, so they can be found in tests and when debugging. The `<form>` gets `<name>-form` (e.g. `login-form`), its drawer or modal gets `<name>` (e.g. `add-product-drawer`, whose form is `add-product-drawer-form`). The shared `Drawer`, `Dialog`, `Modal`, `DrawerForm` and `FormDrawer` take it as a `data-testid` prop.
