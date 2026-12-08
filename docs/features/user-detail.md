# User detail

Lets an admin read the details of a single user. Backend only: it supports the admin user drawer (MK-049).

|               |                                                        |
| ------------- | ------------------------------------------------------ |
| **Status**    | In progress                                            |
| **Issue**     | [#250](https://github.com/Alessia-C/Careme/issues/250) |
| **Users**     | Admin                                                  |
| **Pages**     | None yet                                               |
| **Endpoints** | [`GET /api/users/:id`](../api/users-detail.md)         |

## Behavior

1. `GET /api/users/:id` answers `200` with the user (`id`, `first_name`, `last_name`, `email`, `role`, `status`).
2. An id that is malformed or belongs to nobody gets `404`.
3. Anyone who is not an active admin gets `401` or `403`.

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
- E2E tests: None
- The SQL function has no automated test.

## Open decisions

- **Done on 2026-12-08:** the migration is applied to the Supabase project with `supabase db push`, approved by the project owner.
- The direct call of the function by a non-admin, the privileges on `has_live_session` and the 1 second target are not verified against the database (project owner).

## Changelog

| Date       | Change                 | PR   |
| ---------- | ---------------------- | ---- |
| 2026-12-08 | Initial implementation | #252 |
