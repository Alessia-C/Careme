# Commands

Full command reference, moved from CLAUDE.md. Read it when running or debugging tests and builds.

```bash
npm run dev              # Vite frontend only (:5173) — /api/* is NOT served
vercel dev               # frontend + api/ functions (:3000); loads Vercel "Development" env vars, not .env.local
npm run docs:api         # Swagger UI for docs/api/openapi.yaml (:3001, local only, GET only unless `-- --allow-writes`; needs vercel dev)
npm run build            # tsc type-check + vite build → dist/
npm run lint             # ESLint (flat config)
npm run format:check     # Prettier check (npm run format to write)

npm test                             # Vitest, once
npx vitest run src/App.test.tsx      # single test file
npx vitest run -t "test name"        # single test by name
npm run test:coverage                 # unit tests + coverage report (text, html, lcov in coverage/)

npm run test:e2e                     # Playwright, builds + serves on 127.0.0.1:4173
npx playwright test e2e/smoke.spec.ts --project=chromium   # single E2E file/browser
```

- Coverage: `npm run test:coverage` is the single command, also run by CI. It measures `src/`, `api/` and `shared/` (test files, `*.d.ts`, `src/main.tsx` and `api/_lib/test-helpers.ts` excluded) and fails if lines, statements, functions or branches fall below 60% overall. The thresholds are in `vite.config.ts`.
- `@visual` E2E tests are skipped locally (`grepInvert` unless `CI` is set). Baselines are Chromium only, in `e2e/__screenshots__/chromium/`, and Linux-generated: do not commit images made on macOS or Windows. To update them, add the `update-snapshots` label to the PR, take the PNGs from the `playwright-report` artifact, commit them and remove the label (steps in the README). Details and the list of screens: `docs/features/visual-regression.md`.
- `E2E_BASE_URL` runs E2E against an existing URL (e.g. a Vercel preview) instead of building locally. Previews are behind Deployment Protection: also set `VERCEL_AUTOMATION_BYPASS_SECRET` (Vercel → Settings → Deployment Protection → Protection Bypass for Automation). Traces are off in this mode.
- Accessibility: `e2e/a11y.spec.ts` (axe, WCAG 2 A and AA, fails on critical and serious violations) and `e2e/keyboard.spec.ts` (keyboard-only flows and tab order) are normal E2E specs: they run with the rest on Chromium, Firefox and WebKit, locally and in CI, and in `e2e-preview` (the API is mocked). The tab order tests are skipped in WebKit. Details and manual checks: `docs/features/accessibility-audit.md`.
- `e2e/perf.spec.ts` (performance audit) runs only with `E2E_BASE_URL` and `PERF_AUDIT=1`, on Chromium, against a deployment and with the real API (read-only requests), best with `--workers=1`: it is skipped everywhere else. Details: `docs/features/performance-audit.md`.
- `e2e/security-review.spec.ts` (security review) runs only with `E2E_BASE_URL` on `localhost` or `127.0.0.1`, `SECURITY_REVIEW=1` and the four `SECURITY_USER_*` credentials of two test accounts (role `user`), on Chromium, with the real API, best with `--workers=1`: it is skipped everywhere else, and always in CI. It writes one product and removes it. Keep the credentials in the shell or in `.env.local`, never in the repository. Details: `docs/features/security-review.md`.
- E2E specs import `test` and `expect` from `e2e/test.ts`, not from `@playwright/test`: any `/api/*` request without a mock is aborted and fails the test.
- The `e2e-preview` job (`e2e.yml`, the only jobs left in that file) runs the suite, without `@visual`, on successful preview deployments of the branches of this repository, Dependabot ones excluded (`preview-gate` job), with the secret taken from GitHub Actions secrets. The API stays mocked, so backend and database are not covered. `e2e/preview.spec.ts` (rewrites and headers of `vercel.json`) runs only there.
- Pre-commit hook (Husky + lint-staged) runs ESLint `--fix` and Prettier on staged files.
- CI (`.github/workflows/ci.yml`): a `changes` job skips `quality` and `e2e` when a PR touches only `docs/`, `.claude/` or `*.md` (changes to the workflows always run everything). `quality` runs lint, format check, build and coverage. `e2e` (`e2e-run.yml`, reusable) runs Playwright on Chromium for PRs and on Chromium/Firefox/WebKit for pushes to `staging` and `main`. `audit` (`npm audit --omit=dev --audit-level=high`, then `npm audit --audit-level=critical` on dev dependencies too) runs weekly and when `package.json` or the lockfile change. `ci-success` is the only required check: it fails if a job failed or was cancelled, and a skipped job counts as success.
