# User detail

Lets an admin read the details of a single user, from the admin home. Backend `GET /api/users/:id` and the detail drawer.

|               |                                                        |
| ------------- | ------------------------------------------------------ |
| **Status**    | In progress                                            |
| **Issue**     | [#250](https://github.com/Alessia-C/Careme/issues/250) |
| **Users**     | Admin                                                  |
| **Pages**     | Admin home (`/`, drawer)                               |
| **Endpoints** | [`GET /api/users/:id`](../api/users-detail.md)         |

## Behavior

1. `GET /api/users/:id` answers `200` with the user (`id`, `first_name`, `last_name`, `email`, `role`, `status`).
2. An id that is malformed or belongs to nobody gets `404`.
3. Anyone who is not an active admin gets `401` or `403`.
4. The admin home table has an "Actions" column, with a button of three dots on each row (named "Open details of" the user). It opens the detail drawer, which has the name of the user as title and shows the email, the role and the status. It is shown at once with the name of the list, and the detail is loaded under it.
5. The drawer has "Update" (see [User update](user-update.md)) and "Delete", disabled: it is in the design, but deleting a user from the page is not built yet.
6. A user that is not found says "User not found". A failure to load says "We couldn’t load the user" with "Try again". A `403` ends the session, like in the list.
7. Esc, the X and "Close" close it. A click outside does not.

## Business rules

- Any user can be read, admins and `blocked` users included.
- Missing names are returned as empty strings, as in the [user list](user-list.md).

## Data

Reads `profiles` (`id`, `first_name`, `last_name`, `role`, `status`) and the email of `auth.users`, through the `get_user` function ([migration](../../supabase/migrations/20261209120000_add_get_user.sql)). Writes nothing.

## Security and access

- Only an active admin with a live session. The API checks the role, and the database function checks it again, with the status and the session.
- The function is `security definer`, so RLS does not apply inside it. The service role key is not used.
- A `blocked` user, admins included, gets `403`.
- The response holds another person's email and is not cacheable.

## Tests

- Unit tests: [`api/users/_routes/detail.test.ts`](../../api/users/_routes/detail.test.ts)
- Wiring over HTTP: [`api/users/_app.test.ts`](../../api/users/_app.test.ts)
- Drawer: [`UserDetailDrawer.test.tsx`](../../src/pages/AdminHomePage/components/UserDetailDrawer/UserDetailDrawer.test.tsx), [`useUser.test.tsx`](../../src/hooks/useUser/useUser.test.tsx), [`usersApi.test.ts`](../../src/lib/users/usersApi.test.ts)
- E2E tests: [`e2e/users-list.spec.ts`](../../e2e/users-list.spec.ts)
- The SQL function has no automated test.

## Open decisions

- **Done on 2026-12-08:** the migration is applied to the Supabase project with `supabase db push`, approved by the project owner.
- The direct call of the function by a non-admin, the privileges on `has_live_session` and the 1 second target are not verified against the database (project owner).

## Changelog

| Date       | Change                          | PR      |
| ---------- | ------------------------------- | ------- |
| 2026-12-08 | Initial implementation          | #252    |
| 2026-12-12 | Detail drawer in the admin home | Pending |
