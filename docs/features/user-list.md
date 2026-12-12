# User list

Lets an admin see all registered users, to monitor and manage the accounts. The admin home shows them in a read-only table ([#85](https://github.com/Alessia-C/Careme/issues/85)), on top of `GET /api/users`.

|               |                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                             |
| **Issue**     | [#80](https://github.com/Alessia-C/Careme/issues/80) (API), [#85](https://github.com/Alessia-C/Careme/issues/85) (page) |
| **Users**     | Admin                                                                                                                   |
| **Pages**     | Admin home (`/`, role `admin`)                                                                                          |
| **Endpoints** | [`GET /api/users`](../api/users-list.md)                                                                                |

## Behavior

1. `GET /api/users` answers `200` with a page of users (`id`, `first_name`, `last_name`, `email`, `role`, `status`) and the `total`.
2. A page after the last one is empty and keeps the total.
3. Anyone who is not an active admin gets `401` or `403`, and invalid pagination gets `400`.
4. The admin home has no visible title (its `h1`, "Users list", is only for assistive technology), and shows a table with name, email, role and status of each user. Names are "first last", or a dash when the profile has none, next to an avatar with the initials. The role is plain text, in bold for admins, and the status has a dot, green for Active and red for Blocked. The last column, "Actions", has a button of three dots that opens the [detail](user-detail.md) of the user.
5. The table shows one page at a time. Its footer, inside the card, has "Rows per page" on the left and the range ("1–5 of 8") with the arrows "Previous page" and "Next page" on the right. "Previous page" is disabled on the first page and "Next page" on the last. The footer is always there, also with a single page.
6. "Rows per page" (5, 10 or 20, default 10) changes the page size and goes back to the first page. The previous page stays visible while the new one loads.
7. While the first page loads the page shows a loading state, with no users it shows "No users yet", and when a page fails it shows an error with "Try again" that asks for the same page again, plus "Previous page" when it is not the first, so the admin can leave a page that fails.
8. A page seen less than 30 seconds ago is shown at once when the admin goes back to it, without asking the API again.
9. A screen reader hears the new range ("6–10 of 25") when the page changes.
10. The search field (label "Search users by name or email") finds a user by first name, last name or email, ignoring the case; a part of the text is enough, and the first name alone, the last name alone or the email alone is enough (the full name "Anna Rossi" is not required to match). It is the shared `SearchField`, like the product search: it searches when the user presses Enter, or 400 ms after the last key, and the term is trimmed first. Clearing the field restores the full list at once.
11. A search goes back to the first page and `total` counts the matches only, so the pagination follows it. The previous list stays on screen while the new one loads, and a screen reader hears "Loading users…".
12. A search with no match shows "No users found" (announced to screen readers) and keeps the field, so the admin can try another term.
13. A term longer than 100 characters or with `%`, `_`, `\`, `*`, `"`, `,`, `(`, `)` or NUL shows an inline error announced to screen readers and sends no request.
14. A `403` (the account was blocked or lost the admin role) ends the session like a `401`: the admin goes to `/login`.

## Business rules

- Every registered user is listed, other admins and `blocked` users included, so that an admin can block and unblock them. The admin who is signed in is not: the database function leaves them out of the page and of the total, so they cannot block themselves from the list. It is done by the migration [`20261212130000_exclude_caller_from_list_users.sql`](../../supabase/migrations/20261212130000_exclude_caller_from_list_users.sql), applied on 2026-12-12.
- The search runs in the `list_users` function, because the emails are in `auth.users`. `%`, `_` and `\` are escaped there, so they never act as wildcards (the API also rejects them, as the product search does). Admins and `blocked` users are found too; the signed-in admin is still left out. The term is not logged or sent to Sentry, because it can be an email. The rules of the term are in `shared/search.ts`, used by the product list too. The migration [`20261212140000_add_search_to_list_users.sql`](../../supabase/migrations/20261212140000_add_search_to_list_users.sql) replaces the function (a new `p_search` argument) and is **not applied yet**.
- Pages hold 10 users by default and 20 at most. "Rows per page" offers 5, 10 and 20.
- The list can change without the admin (signups, another admin blocking an account), so a page is fresh for 30 seconds only. The page does not poll, and focus and reconnect do not ask again. "Try again" does.
- If users are deleted and the current page ends up past the last one, the page goes back to the last page, and the other pages already read are asked again, because their totals are out of date.
- Roles are shown as User and Admin, statuses as Active and Blocked. The Figma mock shows a "Pending" status that the database does not have.
- Users are sorted by creation date, newest first, with the id as tie-break. A user just created is the first one of the first page. Missing names are returned as empty strings.

## Data

Reads `profiles` (`id`, `first_name`, `last_name`, `role`, `status`) and the email of `auth.users`, through the `list_users` function ([migration](../../supabase/migrations/20261207120000_add_list_users.sql), order changed by [this one](../../supabase/migrations/20261212120000_order_list_users_by_creation.sql), search added by [this one](../../supabase/migrations/20261212140000_add_search_to_list_users.sql)), and `profiles.created_at` for the order. Writes nothing.

## Security and access

- Only an active admin with a live session. The API checks the role, and the database function checks it again, with the status and the session.
- The function is `security definer`, so RLS does not apply inside it. The service role key is not used.
- A `blocked` user, admins included, gets `403`.
- The response holds other people's emails and is not cacheable.

## Tests

- Unit tests, API: [`api/users/_routes/list.test.ts`](../../api/users/_routes/list.test.ts)
- Unit tests, frontend: [`usersApi.test.ts`](../../src/lib/users/usersApi.test.ts), [`useUsers.test.tsx`](../../src/hooks/useUsers/useUsers.test.tsx), [`useUsersPagination.test.tsx`](../../src/hooks/useUsersPagination/useUsersPagination.test.tsx), [`SearchField.test.tsx`](../../src/components/SearchField/SearchField.test.tsx), [`search.test.ts`](../../shared/search.test.ts), [`UsersListContent.test.tsx`](../../src/pages/AdminHomePage/components/UsersListContent/UsersListContent.test.tsx), [`Table.test.tsx`](../../src/components/Table/Table.test.tsx), [`TablePagination.test.tsx`](../../src/components/Table/TablePagination.test.tsx), [`UsersTable.test.tsx`](../../src/pages/AdminHomePage/components/UsersTable/UsersTable.test.tsx), [`AdminHomePage.test.tsx`](../../src/pages/AdminHomePage/AdminHomePage.test.tsx)
- Wiring over HTTP: [`api/users/_app.test.ts`](../../api/users/_app.test.ts)
- E2E tests: [`e2e/users-list.spec.ts`](../../e2e/users-list.spec.ts) (API mocked, no real data)
- The SQL function has no automated test, and the search has not been checked against the database yet.
- Manual check on 2026-12-07 (Swagger UI, `vercel dev`): the call of an admin works.

## Open decisions

- **Done on 2026-12-07:** the migration is applied to the Supabase project with `supabase db push`, approved by the project owner.
- **Done on 2026-12-12:** [`20261212120000_order_list_users_by_creation.sql`](../../supabase/migrations/20261212120000_order_list_users_by_creation.sql) (order by creation date) is applied with `supabase db push`, approved by the project owner.
- **To do:** apply [`20261212140000_add_search_to_list_users.sql`](../../supabase/migrations/20261212140000_add_search_to_list_users.sql) with `supabase db push`, once the project owner approves. Until then `GET /api/users` fails with a 500 in an environment that has the new API code, because the three-argument function does not exist (project owner).
- Refused callers (`user`, blocked admin, revoked session, anonymous), pagination limits and the 500 ms target are not verified against the database (project owner).
- Whether names may hold control or text direction characters, which are accepted today. [Account](account.md#open-decisions) asks to decide it before admins can list users (project owner).

- "Add" (accessible name "Add user"), at the right of the search field, opens the drawer of [user creation](user-create.md).
- Out of scope for now: search, the Actions menu on each row and the deletion alert.
- The table follows the structure of a mock-up screenshot, with the colors of the existing tokens (not the exact colors of a Figma node). To check against the design (project owner).

## Changelog

| Date       | Change                                                                    | PR  |
| ---------- | ------------------------------------------------------------------------- | --- |
| 2026-12-07 | Initial implementation                                                    | TBD |
| 2026-12-09 | Admin home table with avatar, role pill, status dot and footer pagination | TBD |
| 2026-12-12 | List sorted by creation date, newest first                                | TBD |
| 2026-12-12 | List without the signed-in admin                                          | TBD |
