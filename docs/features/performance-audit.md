# Performance audit

Measures page load times and API read times on a real Vercel deployment and compares them with the targets of the issue, so that a target that is not met is known and has a root cause.

|               |                                                           |
| ------------- | --------------------------------------------------------- |
| **Status**    | In progress                                               |
| **Issue**     | [#93](https://github.com/Alessia-C/Careme/issues/93)      |
| **Users**     | None (developers, run by hand)                            |
| **Pages**     | `/`, `/login`, `/signup`, `/forgot-password`              |
| **Endpoints** | [`GET /api/health`](../api/README.md), `GET /api/auth/me` |

## Behavior

`e2e/perf.spec.ts` takes 10 sequential samples of each target and prints the first sample (closest to a cold start), the median and the p95 of the other nine, and "met" or "GAP". With nine samples the p95 is the slowest one: read it as a worst case. Pages are measured until the first heading is visible, in a new browser context for each sample, so the browser cache never helps. A median above the target fails the test (a soft assertion: every target is reported anyway).

Run it against a deployment, never against `vercel dev` (not representative of the network and of the cold starts):

```bash
E2E_BASE_URL=https://<deployment> VERCEL_AUTOMATION_BYPASS_SECRET=<secret> \
  PERF_AUDIT=1 npx playwright test e2e/perf.spec.ts --project=chromium --workers=1
```

Without `E2E_BASE_URL` and `PERF_AUDIT=1` the tests are skipped, so they never run in CI or in `e2e-preview`.

## Scope

The audit is limited to what is read-only and needs no session or test account: it creates, changes and deletes nothing in the shared Supabase project.

| Target                              | Limit    | Measured with                                     |
| ----------------------------------- | -------- | ------------------------------------------------- |
| Main page load                      | < 1.5 s  | `/` (redirects to the login without a session)    |
| Other pages load                    | < 1 s    | `/login`, `/signup`, `/forgot-password`           |
| API read response                   | < 500 ms | `GET /api/health`, `GET /api/auth/me` (no cookie) |
| API write response                  | < 1 s    | Not measured: needs real writes                   |
| Form submission response            | < 1.5 s  | Not measured: needs real writes                   |
| Login and registration response     | < 1 s    | Not measured: needs real writes and an account    |
| Product detail and the product list | -        | Not measured: need a session                      |

## Results

Run of 2026-12-19 on the Vercel preview of the branch `91-mk-052-tech-visual-regression-baseline`, Chromium, `--workers=1`, 10 samples per target, from a development laptop. All the measured targets are met.

| Target             | Limit  | First   | Median | p95     | Outcome | Note                                                 |
| ------------------ | ------ | ------- | ------ | ------- | ------- | ---------------------------------------------------- |
| `/`                | 1.5 s  | 1703 ms | 901 ms | 1104 ms | Met     | The first load is above the limit (cold start)       |
| `/login`           | 1 s    | 1201 ms | 957 ms | 979 ms  | Met     | Narrow margin: median and p95 at 96-98% of the limit |
| `/signup`          | 1 s    | 802 ms  | 887 ms | 967 ms  | Met     | Narrow margin: p95 at 97% of the limit               |
| `/forgot-password` | 1 s    | 941 ms  | 935 ms | 984 ms  | Met     | Narrow margin: p95 at 98% of the limit               |
| `GET /api/health`  | 500 ms | 394 ms  | 108 ms | 138 ms  | Met     | None                                                 |
| `GET /api/auth/me` | 500 ms | 231 ms  | 107 ms | 166 ms  | Met     | None                                                 |

What the numbers say:

- The three public pages are met with little room: a slower network or a heavier page would push them over the limit. They are the first thing to watch when the pages grow.
- Only the first load after a pause is slower than the limit (`/` 1703 ms, `/login` 1201 ms): a cold start, which a visitor meets after the function has been idle.
- A first run with 6 parallel workers, which made the pages compete for the machine and the network, gave medians of 1.2-1.4 s on the three public pages (a gap). It was an effect of the load of the audit itself, not of the app: that is why the audit must run with `--workers=1`.
- The API is fast: medians around 110 ms, once warm.

No target of the measured ones is a gap, so there is no root cause to record and no critical gap needing a follow-up. The targets left out of the scope (see above) are still open.

## Business rules

- Targets come from the issue #93: the NFR Performance table is not in the repository.
- Numbers depend on the network of the machine that runs the audit and on the `dub1` region: compare runs made from the same place.
- Targets left out of the scope are not "met": they stay open until a write audit is approved.

## Data

None. Only `GET` requests are made.

## Security and access

- The bypass secret is read from the environment only. Traces are off against a deployment, so the bypass cookie is not recorded.
- `GET /api/auth/me` is sent without a session and answers `401`.
- No account, role or `blocked` user is involved.

## Tests

- E2E tests: [`e2e/perf.spec.ts`](../../e2e/perf.spec.ts)

## Open decisions

- Measuring writes, forms, login and registration needs real data on the shared Supabase project and a test account: to decide with the owner of the project.
- Where the full NFR Performance table lives.

## Changelog

| Date       | Change                       | PR   |
| ---------- | ---------------------------- | ---- |
| 2026-12-19 | Read-only audit spec and doc | #280 |
