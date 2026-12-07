# User list

Lets an admin retrieve all registered users, to monitor and manage the accounts. Backend only: the admin page is [#85](https://github.com/Alessia-C/Careme/issues/85).

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| **Status**    | In progress                                          |
| **Issue**     | [#80](https://github.com/Alessia-C/Careme/issues/80) |
| **Users**     | Admin                                                |
| **Pages**     | None yet                                             |
| **Endpoints** | [`GET /api/users`](../api/users-list.md)             |

## Behavior

1. `GET /api/users` answers `200` with a page of users (`id`, `first_name`, `last_name`, `email`, `role`, `status`) and the `total`.
2. A page after the last one is empty and keeps the total.
3. Anyone who is not an active admin gets `401` or `403`, and invalid pagination gets `400`.

## Business rules

- Every registered user is listed, admins and `blocked` users included, so that an admin can block and unblock them.
- Pages hold 10 users by default and 20 at most.
- Users are sorted by last name and first name, ignoring case. Missing names are returned as empty strings and sorted last.

## Data

Reads `profiles` (`id`, `first_name`, `last_name`, `role`, `status`) and the email of `auth.users`, through the `list_users` function ([migration](../../supabase/migrations/20261207120000_add_list_users.sql)). Writes nothing.

## Security and access

- Only an active admin with a live session. The API checks the role, and the database function checks it again, with the status and the session.
- The function is `security definer`, so RLS does not apply inside it. The service role key is not used.
- A `blocked` user, admins included, gets `403`.
- The response holds other people's emails and is not cacheable.

## Tests

- Unit tests: [`api/users/_routes/list.test.ts`](../../api/users/_routes/list.test.ts)
- Wiring over HTTP: [`api/users/_app.test.ts`](../../api/users/_app.test.ts)
- E2E tests: None
- The SQL function has no automated test.
- Manual check on 2026-12-07 (Swagger UI, `vercel dev`): the call of an admin works.

## Open decisions

- **Done on 2026-12-07:** the migration is applied to the Supabase project with `supabase db push`, approved by the project owner.
- Refused callers (`user`, blocked admin, revoked session, anonymous), pagination limits and the 500 ms target are not verified against the database (project owner).
- Whether names may hold control or text direction characters, which are accepted today. [Account](account.md#open-decisions) asks to decide it before admins can list users (project owner).

## Changelog

| Date       | Change                 | PR  |
| ---------- | ---------------------- | --- |
| 2026-12-07 | Initial implementation | TBD |
