# Service unavailable and maintenance pages

When the API or Supabase is down, or the owner closes the site, users see one clear page instead of scattered errors, and the owner can close the site with one switch.

|               |                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                 |
| **Issue**     | [#315](https://github.com/Alessia-C/Careme/issues/315)                                                      |
| **Users**     | Anonymous, Logged-in user, Admin                                                                            |
| **Pages**     | Every route (see [`src/router.tsx`](../../src/router.tsx)) and [`maintenance.html`](../../maintenance.html) |
| **Endpoints** | Every endpoint of [`api/`](../api/README.md) while `MAINTENANCE_MODE` is on, except `GET /api/health`       |

## Behavior

There are three ways to reach the page, with the same text: eyebrow "Service notice", title "We'll be back soon", "The site is temporarily unavailable. Nothing is wrong with your account or your products, and there is nothing you need to do." and "Thank you for your patience." It has no button and no link: the user reloads by hand when the site is up again.

1. **The app is loaded and a call fails.** A `502`, `503` or `504` from any call (a query, a mutation, login, signup, session restore) throws `ServiceUnavailableError`. After the React Query retries, `serviceStatusStore` is set and `RootLayout` shows the `ServiceUnavailable` component instead of the app, also in the middle of a session. There is no way back inside the app: the flag is only cleared by a reload.
2. **`MAINTENANCE_MODE` is on.** Every endpoint of `api/` answers `503` with `Retry-After: 600` and `Cache-Control: no-store`, so the app of the first case shows the page on its first call. `GET /api/health` keeps answering, so UptimeRobot does not report the site as down.
3. **`maintenance.html` is served.** A static page with the same text and look, used when the app cannot be loaded at all. It is reached by the Firewall Redirect rule (see [Closing the site](#closing-the-site)) or by its address.

What does **not** show the page: a network failure on the user's side, a single `500`, a `401` on `/api/auth/*` (it keeps its own meaning: wrong credentials or an expired session) and any other status. They keep their inline error.

Two other cases use the same component with a different message, so they are never read as a maintenance: a render error (the `Sentry.ErrorBoundary` of `src/main.tsx`) shows "Something went wrong", and an unknown path or a failing route (`RouteError`, the router `errorElement`) shows "Page not found" or "Something went wrong".

## Closing the site

There are three switches, from the slowest to the fastest. Steps and rollback are in the incident runbook ([`docs/dev/incident-runbook.md`](../dev/incident-runbook.md)).

| Switch                         | Where                                       | Applies              | Use for                                      |
| ------------------------------ | ------------------------------------------- | -------------------- | -------------------------------------------- |
| `MAINTENANCE_MODE`             | Vercel → Environment Variables (Production) | After a redeploy     | Planned maintenance (migrations)             |
| Firewall rules `Maintenance …` | Vercel → Firewall → Rules                   | At once, no redeploy | Closing the site now: pages and API          |
| Attack Mode or an IP block     | Vercel → Firewall → Rules                   | At once, no redeploy | Hostile traffic, not a closure for the users |

The two Firewall rules are created disabled and are not versioned in the repository (they live in the Vercel dashboard: change them there and update this document):

- **Redirect of the pages**: if the path does not start with `/api` and is not `/maintenance.html` and does not start with `/assets/`, redirect to `/maintenance.html`. The exclusions are the API (it has its own rule), the page itself (no redirect loop) and the CSS and fonts that the page loads, which are in `/assets/`. The redirect must be temporary (302 or 307): a permanent one is remembered by the browser.
- **503 on the API**: if the path starts with `/api` and is not `/api/health`, answer 503.

Both count against the 3 custom rules of the Hobby plan (`Rate limit auth`, from [#301](https://github.com/Alessia-C/Careme/issues/301), uses one).

## Business rules

- The page is neutral on purpose: it does not say if the cause is an outage, an attack or a planned maintenance, so it never claims one.
- Only `502`, `503` and `504` mean "the servers are down". The check is one function, `assertAvailable(response)` in [`src/lib/api/apiFetch.ts`](../../src/lib/api/apiFetch.ts), used by `apiFetch` and by `authApi`.
- The flag is set after the retries of React Query, so a short `502` does not replace the app.
- `maintenance` is the first middleware of every Express app (`createApp`): nothing of the request is read, no token is checked and Supabase is never called while the site is closed. `api/health.ts` and the sentry test endpoint answer in their own way (`sendServiceUnavailable`).
- Any value of `MAINTENANCE_MODE` that is not empty, `0` or `false` turns it on: a typo shows at once as the maintenance page, while an ignored typo would leave the site open during a migration. It is read at every request, but on Vercel it only changes with a redeploy.
- The 503 of `MAINTENANCE_MODE` is not reported to Sentry: it is expected and every request would raise an event.
- `maintenance.html` has no script, no inline style and no request outside our origin (CSP of [#289](https://github.com/Alessia-C/Careme/issues/289)): the CSS and the fonts are the same files as the app. It has `lang`, one heading, a `main` landmark and `noindex`, and `vercel.json` serves it with `Cache-Control: no-store`.
- The text lives in two places, [`messages.ts`](../../src/components/ServiceUnavailable/messages.ts) and `maintenance.html`, and the styles in [`ServiceUnavailable.module.css`](../../src/components/ServiceUnavailable/ServiceUnavailable.module.css) and [`maintenance.css`](../../src/styles/maintenance.css). A unit test fails if the text drifts apart; the styles are kept in step by hand.

## Data

None. No table, column or migration is involved. The flag is in memory (`serviceStatusStore`) and is not persisted.

## Security and access

- Anyone can see the page: it contains no data of the user.
- While `MAINTENANCE_MODE` is on, nothing of `api/` runs except `GET /api/health`, so a `blocked` user and any other caller reach neither Supabase nor the service role. It is not a replacement for RLS or for the API checks, which stay as they are.
- `MAINTENANCE_MODE` is a plain flag, not a secret. It must be set only on Production: on Preview it makes the E2E suite fail.
- Against an attack in progress it is the wrong tool, because a change needs a redeploy: use Attack Mode or an IP block of the Firewall.

## Tests

- Unit tests: [`ServiceUnavailable.test.tsx`](../../src/components/ServiceUnavailable/ServiceUnavailable.test.tsx), [`maintenancePage.test.ts`](../../src/components/ServiceUnavailable/maintenancePage.test.ts), [`serviceStatusStore.test.ts`](../../src/stores/serviceStatusStore.test.ts), [`apiFetch.test.ts`](../../src/lib/api/apiFetch.test.ts), [`apiRequest.test.ts`](../../src/lib/api/apiRequest.test.ts), [`queryClient.test.ts`](../../src/lib/api/queryClient.test.ts), [`authApi.test.ts`](../../src/lib/auth/authApi.test.ts), [`RootLayout.test.tsx`](../../src/routes/RootLayout/RootLayout.test.tsx), [`maintenance.test.ts`](../../api/_lib/maintenance.test.ts), [`maintenance-coverage.test.ts`](../../api/_lib/maintenance-coverage.test.ts), [`app.test.ts`](../../api/_lib/app.test.ts)
- E2E tests: [`e2e/service-unavailable.spec.ts`](../../e2e/service-unavailable.spec.ts) (a mocked 503 on session restore, login and products; a 500 keeps its inline error; unknown path) and the accessibility and external-request check of `maintenance.html` in [`e2e/a11y.spec.ts`](../../e2e/a11y.spec.ts)
- Manual (on a preview, never on production): with `MAINTENANCE_MODE=true` check that the API answers 503 with `Retry-After`, that the app shows the page and that `GET /api/health` answers 200. For the Firewall rules, turn them on and check that every page redirects and `/api/*` answers 503, then turn them off and check that the site works.

## Open decisions

- The Firewall rules exist, disabled, and the Redirect action is available on the Hobby plan. Still to record here after a test on a preview: the status code that the Redirect sends (it must be temporary, 302 or 307) and how fast a change applies.
- Status page: the link from the README, and from the page once the URL exists, is waiting for the status page of [#294](https://github.com/Alessia-C/Careme/issues/294).
- A `GET /api/status` that checks Supabase would be a new endpoint: not included.
- If Vercel itself is down nothing can be served: the status page is the only channel.

## Changelog

| Date       | Change                                                                                      | PR  |
| ---------- | ------------------------------------------------------------------------------------------- | --- |
| 2026-12-31 | Unavailable page, `MAINTENANCE_MODE`, `maintenance.html`; Firewall rules created (disabled) | TBD |
