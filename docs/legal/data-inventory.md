# Personal data inventory

What Careme stores about its users, where, and for how long. Careme is a study project (see [privacy policy](../features/privacy-policy.md)). The test [`shared/data-inventory.test.ts`](../../shared/data-inventory.test.ts) fails if a column of these tables is missing from this file, so update it in the same PR as a migration that adds one.

## Database (Supabase, Postgres)

| Column                       | What it holds                                                                    | Personal data               | Kept                                      |
| ---------------------------- | -------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------- |
| `profiles.id`                | Id of the account (the same as in Supabase Auth)                                 | Identifier                  | Until the account is deleted              |
| `profiles.first_name`        | First name typed at signup                                                       | Yes                         | Until the account is deleted              |
| `profiles.last_name`         | Last name typed at signup                                                        | Yes                         | Until the account is deleted              |
| `profiles.role`              | `user` or `admin`                                                                | No                          | Until the account is deleted              |
| `profiles.status`            | `active` or `blocked`                                                            | No                          | Until the account is deleted              |
| `profiles.created_at`        | When the account was created                                                     | Yes (a date tied to a user) | Until the account is deleted              |
| `products.id`                | Id of the product                                                                | No                          | Until the user or the account is deleted  |
| `products.user_id`           | Owner of the product                                                             | Identifier                  | Until the user or the account is deleted  |
| `products.name`              | Product name typed by the user                                                   | Free text                   | Until the user or the account is deleted  |
| `products.brand`             | Brand typed by the user                                                          | Free text                   | Until the user or the account is deleted  |
| `products.status`            | `new`, `used` or `finished`                                                      | No                          | Until the user or the account is deleted  |
| `products.category`          | `skincare` or `makeup`                                                           | No                          | Until the user or the account is deleted  |
| `products.note`              | Free text, up to 500 characters. It could hold anything: the form warns about it | Free text                   | Until the user or the account is deleted  |
| `products.created_at`        | When the product was added                                                       | Yes (a date tied to a user) | Until the user or the account is deleted  |
| `admin_actions.id`           | Id of the log entry                                                              | No                          | No purge                                  |
| `admin_actions.actor_id`     | Admin who deleted, blocked or unblocked an account                               | Identifier                  | No purge                                  |
| `admin_actions.target_id`    | Account that was deleted, blocked or unblocked                                   | Identifier                  | No purge                                  |
| `admin_actions.action`       | `delete`, `block` or `unblock`                                                   | No                          | No purge                                  |
| `admin_actions.created_at`   | When it happened                                                                 | Yes (a date tied to a user) | No purge                                  |
| `security_events.id`         | Id of the log entry                                                              | No                          | 30 days with no user, 90 days with a user |
| `security_events.event_type` | Failed login, password reset or change, own account deleted                      | No                          | 30 days with no user, 90 days with a user |
| `security_events.user_id`    | User of the event, empty when unknown (a failed login or a reset request)        | Identifier                  | 30 days with no user, 90 days with a user |
| `security_events.ip`         | IP address cut to a /24 (IPv4) or /48 (IPv6) network, empty when unknown         | Yes                         | 30 days with no user, 90 days with a user |
| `security_events.created_at` | When it happened                                                                 | Yes (a date tied to a user) | 30 days with no user, 90 days with a user |

Not stored in these tables: email, password, tokens or request bodies. The security log is purged every day by a `pg_cron` job ([`security-events`](../features/security-events.md)). The `admin_actions` and `security_events` rows of a deleted account stay until the purge or, for `admin_actions`, with no purge: complete deletion of personal data is [#299](https://github.com/Alessia-C/Careme/issues/299).

## Supabase Auth

Supabase Auth keeps the email, the password (hashed), the sessions and its own audit log of the account. Careme never reads these tables from the browser. Deleting an account deletes its Auth user; when the user deletes their own account, its Auth audit entries go too.

## Third-party services

| Service  | Data it receives                                                                                                              |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Supabase | Everything above (database and Auth). One project is shared by local development, previews and production.                    |
| Vercel   | Hosts the site and the API. It keeps its own request logs (IP address, URL, time), as any host does.                          |
| Sentry   | Error reports from the browser and the API: message, stack and route. User info, cookies, headers, bodies and tokens are off. |
| Browser  | The session cookies set by the API. They hold the session tokens and nothing else. No analytics or advertising cookies.       |

There are no backups of the database made by Careme (see [#293](https://github.com/Alessia-C/Careme/issues/293)).
