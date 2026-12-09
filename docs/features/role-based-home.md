# Role-based home

The home page (`/`) depends on the role of the signed-in account: an admin sees the admin home, a `user` sees their product list. An end user never gets the admin screens, and an admin does not get the product list.

|               |                                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                              |
| **Issue**     | [#84](https://github.com/Alessia-C/Careme/issues/84)                                                     |
| **Users**     | Logged-in user, Admin                                                                                    |
| **Pages**     | `/` (see [`src/router.tsx`](../../src/router.tsx))                                                       |
| **Endpoints** | [`/api/auth/login`](../api/auth-login.md) and [`/api/auth/me`](../api/auth-me.md) (they return the role) |

## Behavior

- `/` is still one route under the protected route. [`HomeRoute`](../../src/routes/HomeRoute/HomeRoute.tsx) reads the role from the auth store and renders the home that matches it:
  - `admin`: [`AdminHomePage`](../../src/pages/AdminHomePage/AdminHomePage.tsx), titled "Users". It is a placeholder: the users list ([#85](https://github.com/Alessia-C/Careme/issues/85), documented in [User list](user-list.md)) takes its place.
  - `user`: the product list ([`HomePage`](../../src/pages/HomePage/HomePage.tsx)), as before.
- The role is in the store after a login (the login response) and after a page reload (`GET /api/auth/me`, awaited by [session restore](session-restore.md) before any route renders), so the right home is shown in both cases, without flashing the other one.
- Without a session the protected route sends the visitor to `/login` first, as before.
- Empty, loading and error states: None of its own. The product list and the admin list have theirs.

## Business rules

- The admin home and the product list are never shown to the wrong role.
- A signed-out or unknown role renders nothing: when an admin signs out, the role is cleared before the redirect to `/login`, and the user's home must not appear in between (it would ask the API for products).
- Admins have no product list: they manage users only.
- The token renewal updates only the expiry, so a role changed while the page stays open is picked up at the next reload.

## Data

None. The feature reads `role` from the auth store, which the API fills from `profiles.role`.

## Security and access

- This is a UI choice, not a security boundary. The role in the store comes from the API, but the browser can change what it shows. Real enforcement is server side: the `/api/users` endpoints answer `403` to non-admins and RLS protects the data.
- The code of the admin home is part of the same bundle: it holds no data, only the screen.
- A `blocked` user cannot sign in, and the API refuses their requests.

## Tests

- Unit tests:
  - [`src/routes/HomeRoute/HomeRoute.test.tsx`](../../src/routes/HomeRoute/HomeRoute.test.tsx): home by role, nothing for an unknown role or after an admin signs out, no product request for an admin, after a reload and after a login for both roles, redirect to `/login` without a session.
  - [`src/pages/AdminHomePage/AdminHomePage.test.tsx`](../../src/pages/AdminHomePage/AdminHomePage.test.tsx): the title.
- E2E tests: None yet (planned with [#85](https://github.com/Alessia-C/Careme/issues/85), when the admin home has content).

## Open decisions

- Whether the admin header and badge differ from the user's: not decided.

## Changelog

| Date       | Change                 | PR  |
| ---------- | ---------------------- | --- |
| 2026-12-09 | Initial implementation | TBD |
