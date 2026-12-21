# Test coverage

A single command measures the unit test coverage of the whole codebase and fails when it falls below 60%, so a gap is caught in CI and not by chance.

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| **Status**    | In progress                                          |
| **Issue**     | [#94](https://github.com/Alessia-C/Careme/issues/94) |
| **Users**     | None (developers, in CI)                             |
| **Pages**     | None                                                 |
| **Endpoints** | None                                                 |

## Behavior

`npm run test:coverage` runs the Vitest unit tests with the v8 provider and prints a coverage report. It writes `text`, `html` and `lcov` reports in `coverage/` (open `coverage/index.html` to browse them). The `CI / quality` job runs the same command, so a pull request fails when the totals fall below the thresholds.

Scope:

- Measured: `src/**/*.{ts,tsx}`, `api/**/*.ts` and `shared/**/*.ts`.
- Not measured: test files (`*.test.*`, `*.spec.*` in `src/`, `api/` and `shared/`), `*.d.ts`, `src/main.tsx` and `api/_lib/test-helpers.ts`.

Playwright E2E tests are not part of the coverage figure.

## Business rules

- The totals of lines, statements, functions and branches must each be at least 60%. If one is lower, the command exits with an error. The check is on the overall totals, not on each file.
- The thresholds and the scope are in [`vite.config.ts`](../../vite.config.ts) (`test.coverage`).
- Last measured values (19 December 2026): statements 99.21%, branches 97.94%, functions 99.18%, lines 99.52%.

### Tests of the critical rules

Issue #94 asks for explicit tests of the rules below, not only incidental coverage.

| Rule                                                                               | Explicit tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Password policy (8-20 characters, upper and lower case, number, special character) | [`shared/validation.test.ts`](../../shared/validation.test.ts) (`validatePassword` and the policy message), [`api/account/_validation.test.ts`](../../api/account/_validation.test.ts) (new password on change)                                                                                                                                                                                                                                                                                                                                                                                                                  |
| An admin account cannot be deleted                                                 | [`api/account/_routes/remove.test.ts`](../../api/account/_routes/remove.test.ts) (an admin who deletes their own account is refused), [`api/users/_routes/remove.test.ts`](../../api/users/_routes/remove.test.ts) (an admin target is refused, also when only the database finds it), [`UserDetailDrawer.test.tsx`](../../src/pages/AdminHomePage/components/UserDetailDrawer/UserDetailDrawer.test.tsx) (no Delete for an admin, who can only be blocked), [`DangerZoneSection.test.tsx`](../../src/routes/AppLayout/components/ProfileDrawer/components/DangerZoneSection/DangerZoneSection.test.tsx) (disabled for an admin) |
| No self-deletion by an admin, no removal of the `admin` role                       | [`api/account/_routes/remove.test.ts`](../../api/account/_routes/remove.test.ts), [`api/users/_routes/update.test.ts`](../../api/users/_routes/update.test.ts) (a `role` sent in the body is rejected with 400; the database side, the `prevent_privilege_change` trigger, is not covered by unit tests), [`UserDetailDrawer.test.tsx`](../../src/pages/AdminHomePage/components/UserDetailDrawer/UserDetailDrawer.test.tsx) (the role cannot be changed, an admin cannot block their own account)                                                                                                                               |
| Duplicate product (same name and brand)                                            | [`api/products/_routes/create.test.ts`](../../api/products/_routes/create.test.ts) (a duplicate is flagged with its id and the product is created anyway; the lookup is limited to the caller's products, by exact name and brand; rate limit and error cases)                                                                                                                                                                                                                                                                                                                                                                   |

## Data

None. The command reads source files and writes only the `coverage/` folder (ignored by git).

## Security and access

- Anyone who can run the repository can run the command. It needs no environment variable and does not call Supabase: the tests use mocks.
- The database rules (RLS, the `prevent_privilege_change` trigger) are not covered by these unit tests: they are in SQL migrations.

## Tests

- Unit tests: all the `*.test.ts` and `*.test.tsx` files under `src/`, `api/` and `shared/`; the ones for the critical rules are listed above.
- E2E tests: None

## Open decisions

- The 60% threshold applies to the overall totals only. Whether to also set a per-file threshold or raise the overall one (the current values are far above 60%) is not decided.
- The database rules (SQL) have no automated coverage measure.

## Changelog

| Date       | Change                                                                        | PR  |
| ---------- | ----------------------------------------------------------------------------- | --- |
| 2026-12-19 | Coverage on `src/`, `api/` and `shared/` with a 60% threshold, single command | #94 |
