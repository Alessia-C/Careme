# Alerts and uptime monitoring

Sentry alert rules and an UptimeRobot monitor tell the owner by email when the app returns server errors or stops answering, so a problem is noticed before a user reports it.

|               |                                                        |
| ------------- | ------------------------------------------------------ |
| **Status**    | In progress                                            |
| **Issue**     | [#294](https://github.com/Alessia-C/Careme/issues/294) |
| **Users**     | Owner (the person who receives the alerts)             |
| **Pages**     | None                                                   |
| **Endpoints** | [`GET /api/health`](../api/README.md) (unchanged)      |

## Behavior

The rules live in the dashboards of Sentry, UptimeRobot and Vercel, so they are not versioned in the repository. Change them there and update this document. Notifications go by email to the project owner; the address is set in each dashboard and is not written in the repository.

| Source      | Rule                               | Threshold (proposed)                                                             | Why                                                                                                                                                                         |
| ----------- | ---------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sentry      | Spike of 5xx errors                | More than 5 error events in 5 minutes                                            | A few isolated errors are noise; a burst means a broken deploy or a database outage.                                                                                        |
| Sentry      | Spike of errors on one route       | The same issue seen more than 10 times in 1 hour                                 | One failing route can hide behind a low overall count.                                                                                                                      |
| Sentry      | New issue in production            | Any new issue, environment `production`                                          | A new kind of error is worth reading even if it happens once.                                                                                                               |
| UptimeRobot | HTTP monitor on `GET /api/health`  | Every 5 minutes (free plan minimum), alert on the first failure                  | `/api/health` does not load Express or the database, so a failure means Vercel itself is failing.                                                                           |
| Supabase    | Database size (Reports → Database) | By hand, once a week and after a signup flood: act at 400 MB of the 500 MB quota | The quota is a fair-use limit on the daily average: above it the project answers 402 to everybody. The [account limit](account-limit.md) caps the damage of a signup flood. |
| Vercel      | 401 and 429 on `/api/auth`         | More than 100 responses with status 429 in one day                               | The Firewall rule `Rate limit auth` (30 requests per minute per IP) answers 429; a high count means a brute-force attempt.                                                  |

## Business rules

- `GET /api/health` stays stable and does not query the database. The monitor therefore does not prevent the Supabase pause of the free tier (see `CLAUDE.md`, Environment).
- No second monitor with a real read: it would need a new endpoint, and the decision is to not add one. A paused Supabase project is noticed through the 5xx alerts of Sentry instead.
- Sentry cannot alert on 401 and 429: the Express `errorHandler` does not capture 4xx responses. Those counts come from Vercel (Firewall events and logs).
- Sentry data collection stays as in [`api/_lib/sentry.ts`](../../api/_lib/sentry.ts): no bodies, cookies, headers or query strings. Alert rules do not change it.
- Alert webhooks, API keys and the owner's address are never committed.

## Data

None. No table or column is read or written.

## Security and access

- The alert rules and the notification address are editable only by whoever owns the Sentry, UptimeRobot and Vercel accounts.
- Alerts carry the Sentry issue title and link, never request bodies or credentials.
- Nothing changes for `blocked` users or for roles.

## How to test the alerts

Manual checks, to repeat after any change to a rule. Use a preview deployment, never production, and never run the burst script from CI.

1. Sentry: call `/api/sentry-test` on a preview (it answers 404 in production) and check that the "new issue" email arrives.
2. UptimeRobot: use "Send test alert" on the monitor and check that the email arrives.
3. 429: run `node scripts/auth-burst.mjs <preview-url>` (see [`docs/architecture/backend.md`](../architecture/backend.md), Rate limiting) and check that the Firewall events show the 429 responses.

## Tests

- Unit tests: [`api/_lib/health.test.ts`](../../api/_lib/health.test.ts) covers `/api/health`, which this feature does not change.
- E2E tests: None. The alerts are verified by hand as described above.

## Open decisions

- Vercel Hobby may offer no alert on Firewall events or logs: if so, the 429 threshold is checked by hand in the dashboard. To verify on the current Vercel limits page.
- Sentry free plan limits on alert rules: to verify when the rules are created.

## Changelog

| Date       | Change                               | PR      |
| ---------- | ------------------------------------ | ------- |
| 2026-12-30 | Rules, thresholds and test procedure | TBD     |
| 2026-12-31 | Database size check by hand (#304)   | Pending |
