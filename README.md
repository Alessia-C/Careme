# Careme

A web app for tracking personal skincare and makeup products: what you own, which brand it is, and whether it's new, in use or finished.

> **Status:** foundation milestone. The tooling, database schema, CI and test setup are in place. The UI is still a placeholder (`src/App.tsx` renders only the title), and the backend exposes two smoke endpoints.

## Contents

- [About](#about)
- [Requirements](#requirements)
- [Installation](#installation)
- [Environment variables](#environment-variables)
- [Configuration](#configuration)
- [Usage](#usage)
- [Testing](#testing)
- [Building](#building)
- [Code quality](#code-quality)
- [Project structure](#project-structure)
- [API documentation](#api-documentation)
- [Security](#security)
- [Closing the site](#closing-the-site)
- [Troubleshooting](#troubleshooting)

## About

### Tech stack

| Layer      | Technology                                                                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend   | React 19, TypeScript 6, Vite 6                                                                                                                                         |
| Backend    | Vercel serverless functions (Node, `@vercel/node`) in [`api/`](api/)                                                                                                   |
| Database   | Supabase: Postgres 17, Auth, Row Level Security; client `@supabase/supabase-js` 2                                                                                      |
| Monitoring | Sentry (`@sentry/react` in the frontend, `@sentry/node` in `api/`), UptimeRobot on `/api/health` (rules: [`docs/features/monitoring.md`](docs/features/monitoring.md)) |
| Testing    | Vitest 4 + Testing Library (unit), Playwright 1.63 (E2E and visual regression)                                                                                         |
| Tooling    | ESLint 10, Prettier 3, Husky + lint-staged, GitHub Actions, Dependabot                                                                                                 |
| Hosting    | Vercel (preview deployment per PR, production from `main`)                                                                                                             |

## Requirements

| Tool                                                                                   | Version                             | Needed for                                                 |
| -------------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------- |
| [Node.js](https://nodejs.org/)                                                         | **22.13+** (see [`.nvmrc`](.nvmrc)) | Everything. ESLint 10 does not run on Node 20.17 or older. |
| npm                                                                                    | Comes with Node                     | Installing dependencies                                    |
| [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) | 2.x                                 | Applying migrations and generating database types          |
| [Vercel CLI](https://vercel.com/docs/cli)                                              | Latest                              | Running the `api/` functions locally (`vercel dev`)        |

With [nvm](https://github.com/nvm-sh/nvm), `nvm install && nvm use` picks up the version from `.nvmrc`.

Install the CLIs globally if you don't have them:

```bash
npm install -g supabase vercel   # or: brew install supabase/tap/supabase
```

You also need access to a hosted **Supabase project**: the team's development project, or a free project of your own. The project runs against hosted Supabase, so Docker is **not** required.

You only need the Supabase CLI and the Vercel CLI to work on the backend. The frontend, unit tests and E2E tests run with Node alone.

## Installation

```bash
# 1. Clone and install
git clone https://github.com/Alessia-C/Careme.git
cd Careme
nvm use                 # optional, switches to the Node version in .nvmrc
npm install             # also installs the Husky pre-commit hook

# 2. Install Playwright browsers (once per machine, only for E2E tests)
npx playwright install chromium firefox webkit

# 3. Link the Supabase project and apply the migrations
supabase login
supabase link --project-ref <project-ref>   # asks for the database password
supabase db push        # applies supabase/migrations/ to the linked project

# 4. Create your env file
cp .env.example .env.local
```

`<project-ref>` is the ID in the project URL (`https://<project-ref>.supabase.co`). If the project already has every migration, `supabase db push` reports that it's up to date.

Then fill in `.env.local` with the values from the Supabase dashboard, under **Project Settings → API**:

| Supabase dashboard                       | Variable(s) in `.env.local` |
| ---------------------------------------- | --------------------------- |
| Project URL                              | `SUPABASE_URL`              |
| `anon` public key                        | `SUPABASE_ANON_KEY`         |
| `service_role` key                       | `SUPABASE_SERVICE_ROLE_KEY` |
| Secret key (`sb_secret_…`, **API Keys**) | `SUPABASE_SECRET_KEY`       |

If the project is already linked on Vercel, `vercel env pull .env.local` downloads the same values instead.

Check the setup:

```bash
npm test                # unit tests pass
vercel dev              # then open http://localhost:3000/api/health
                        # → {"status":"ok",...} (the API is served; Supabase is not checked)
```

> The first `vercel dev` asks you to link the folder to a Vercel project. To link to the existing project you need access to the Vercel team. Otherwise, choose to create a new project under your own account. Nothing gets deployed by `vercel dev`.

## Environment variables

All variables are listed in [`.env.example`](.env.example). Put local values in `.env.local`, which is git-ignored. Never commit real keys.

| Variable                                            | Used by          | Required                                           | Description                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------- | ---------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SUPABASE_URL`                                      | `api/` functions | Yes, for every endpoint using Supabase             | Supabase project URL: `https://<project-ref>.supabase.co`.                                                                                                                                                                                                                                                                           |
| `SUPABASE_ANON_KEY`                                 | `api/` functions | Yes, for every endpoint using Supabase             | Public anon key. Row Level Security applies to every request made with it.                                                                                                                                                                                                                                                           |
| `SUPABASE_SERVICE_ROLE_KEY`                         | `api/` functions | Yes, for `POST /api/users` and the security log    | Service role key. **Bypasses RLS: server-side only, never expose it to the browser** (never prefix it with `VITE_`).                                                                                                                                                                                                                 |
| `APP_URL`                                           | `api/` functions | Yes, for `/api/auth/recover` and `POST /api/users` | Base URL of the app (no trailing path), used to build the password reset link `<APP_URL>/reset-password`. Never taken from the request. It must be in the Supabase **Redirect URLs**.                                                                                                                                                |
| `TURNSTILE_SECRET_KEY`                              | `api/` functions | Yes, for login, signup and `/api/auth/recover`     | Cloudflare Turnstile secret, used to verify the captcha token. **Server-side only: never prefix it with `VITE_`.** Without it, or with a Cloudflare test secret in Production, those endpoints answer 503. Real key in Production only; the public test secret `1x0000000000000000000000000000000AA` in Preview, Development and CI. |
| `VITE_TURNSTILE_SITE_KEY`                           | Frontend (Vite)  | Yes, for the login, signup and recover forms       | Cloudflare Turnstile public site key. Without it the forms show an error and cannot be sent. Real key in Production only; the test key `1x00000000000000000000AA` in Preview, Development and CI.                                                                                                                                    |
| `MAINTENANCE_MODE`                                  | `api/` functions | No                                                 | Closes the API: `1` or `true` makes every endpoint answer 503, except `GET /api/health`. Off when empty, `0` or `false`. Set it only on **Production**; a change needs a redeploy.                                                                                                                                                   |
| `SENTRY_DSN`                                        | `api/` functions | No                                                 | Sentry DSN for the serverless functions. Sentry is disabled when empty. Same value as `VITE_SENTRY_DSN`, from Sentry → **Settings → Projects → careme → Client Keys (DSN)**. The DSN is not a secret.                                                                                                                                |
| `VITE_SENTRY_DSN`                                   | Frontend (Vite)  | No                                                 | Sentry DSN for the browser. Sentry is disabled when empty. Same value as `SENTRY_DSN`.                                                                                                                                                                                                                                               |
| `E2E_BASE_URL`                                      | Playwright       | No                                                 | Runs E2E tests against an already running URL (for example a Vercel preview) instead of building and serving locally.                                                                                                                                                                                                                |
| `VERCEL_AUTOMATION_BYPASS_SECRET`                   | Playwright       | Only for a protected preview                       | Vercel Protection Bypass for Automation secret, used with `E2E_BASE_URL`. In CI it is a GitHub Actions secret. Never commit it.                                                                                                                                                                                                      |
| `SECURITY_REVIEW`                                   | Playwright       | No                                                 | Set to `1` to run `e2e/security-review.spec.ts` (needs `E2E_BASE_URL`). It writes to the deployment: see `docs/features/security-review.md`.                                                                                                                                                                                         |
| `SECURITY_USER_A_EMAIL`, `SECURITY_USER_A_PASSWORD` | Playwright       | Only for the security review                       | Credentials of the first test account (role `user`). Never commit them.                                                                                                                                                                                                                                                              |
| `SECURITY_USER_B_EMAIL`, `SECURITY_USER_B_PASSWORD` | Playwright       | Only for the security review                       | Credentials of the second test account (role `user`). Never commit them.                                                                                                                                                                                                                                                             |
| `CI`                                                | Playwright       | No                                                 | Set automatically on GitHub Actions. Turns on retries, the GitHub reporter and the `@visual` tests.                                                                                                                                                                                                                                  |

Only variables prefixed with `VITE_` are exposed to frontend code (`import.meta.env.VITE_*`). Everything else is only available to the serverless functions (`process.env.*`).

**Where the values live in other environments:**

- **Vercel (preview/production):** Project → Settings → Environment Variables. `vercel env pull .env.local` downloads them into your local file.
- **GitHub Actions:** only the `e2e-preview` job needs a secret, `VERCEL_AUTOMATION_BYPASS_SECRET`.

> **`vercel dev` and Sentry:** `vercel dev` loads the **Development** environment variables of the linked Vercel project, not the root `.env.local`. To capture errors locally, `SENTRY_DSN` must also exist on Vercel for the Development environment. Variables marked **Sensitive** on Vercel are not available in Development.

## Configuration

All configuration lives in the repository root unless noted otherwise.

| File                                               | What it configures                                                                                                                                                                                                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`vite.config.ts`](vite.config.ts)                 | Vite with the React plugin, plus the **Vitest** config: `happy-dom` environment, global test APIs, setup file `src/setupTests.ts`, v8 coverage on `src/`, `api/` and `shared/` (excluding tests, `.d.ts`, `main.tsx` and `api/_lib/test-helpers.ts`) with a 60% threshold |
| [`tsconfig.json`](tsconfig.json)                   | Strict TypeScript, `noEmit` (Vite does the bundling), `bundler` module resolution, `react-jsx`. Covers `src/`, `api/` and `shared/` (code shared by frontend and API); import aliases `@/` and `@shared/` (mirrored in `vite.config.ts`)                                  |
| [`eslint.config.mjs`](eslint.config.mjs)           | ESLint flat config: JS recommended, `typescript-eslint` recommended, React Hooks rules, `react-refresh`; `eslint-config-prettier` turns off formatting rules                                                                                                              |
| [`.prettierrc.json`](.prettierrc.json)             | Single quotes, semicolons, trailing commas, 80-column lines, 2-space indent, LF line endings. [`.prettierignore`](.prettierignore) skips build output, reports, the lockfile and screenshot baselines                                                                     |
| [`playwright.config.ts`](playwright.config.ts)     | Chromium, Firefox and WebKit; builds and serves the app on `127.0.0.1:4173` unless `E2E_BASE_URL` is set; `@visual` tests and retries only in CI                                                                                                                          |
| [`supabase/config.toml`](supabase/config.toml)     | Supabase CLI configuration (project ID, Postgres 17). Its ports and local-stack settings only apply to a Docker-based local stack, which this project doesn't use                                                                                                         |
| [`package.json`](package.json) → `lint-staged`     | What the pre-commit hook runs: ESLint `--fix` + Prettier on JS/TS files, Prettier on JSON/Markdown/YAML                                                                                                                                                                   |
| [`.husky/pre-commit`](.husky/pre-commit)           | Runs `lint-staged` before every commit                                                                                                                                                                                                                                    |
| [`.github/workflows/`](.github/workflows/)         | `ci.yml` (change filter, lint, format check, build, unit tests with coverage, E2E, `npm audit`, `ci-success`), `e2e-run.yml` (reusable Playwright run, uploads the report) and `e2e.yml` (E2E on Vercel previews)                                                         |
| [`.github/dependabot.yml`](.github/dependabot.yml) | Weekly update PRs on Mondays for npm and GitHub Actions; minor and patch npm updates are grouped into one PR for dev and one for production dependencies                                                                                                                  |

## Usage

### Running the app

| Command           | What it runs                                                                      | URL                   |
| ----------------- | --------------------------------------------------------------------------------- | --------------------- |
| `npm run dev`     | Vite dev server with hot reload. **Frontend only**: `/api/*` is not served.       | http://localhost:5173 |
| `vercel dev`      | Frontend **and** the `api/` serverless functions, the same way Vercel serves them | http://localhost:3000 |
| `npm run preview` | Serves the production build from `dist/`. Run `npm run build` first.              | http://localhost:4173 |

Use `npm run dev` for UI work and `vercel dev` when you need the API. At the moment the homepage (`/`) shows only the **Careme** heading.

### Calling the API

With `vercel dev` running:

```bash
curl http://localhost:3000/api/health
# {"status":"ok","timestamp":"2026-10-05T09:30:00.000Z"}
```

Every endpoint, including its parameters and error cases, is documented in [`docs/api/`](docs/api/README.md). To browse the OpenAPI spec in Swagger UI (local only), keep `vercel dev` running and start `npm run docs:api`, then open http://127.0.0.1:3001.

### Database (Supabase)

| Command                                                                | Purpose                                                        |
| ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| `supabase migration new <name>`                                        | Create a new, empty migration file in `supabase/migrations/`   |
| `supabase db push`                                                     | Apply pending migrations to the linked project                 |
| `supabase migration list`                                              | Compare local migrations with the ones applied on the project  |
| `supabase gen types typescript --linked > src/types/database.types.ts` | Regenerate the TypeScript database types after a schema change |

To browse data, tables and policies, use the project's dashboard on [supabase.com](https://supabase.com/dashboard).

## Testing

### Unit and component tests (Vitest)

Tests are in `src/**/*.{test,spec}.{ts,tsx}` and run in `happy-dom` with Testing Library.

```bash
npm test                 # run once
npm run test:watch       # watch mode
npm run test:coverage    # with coverage report → coverage/index.html
```

### End-to-end tests (Playwright)

Tests are in [`e2e/`](e2e/) and run on Chromium, Firefox and WebKit. Playwright builds the app and serves it on port 4173, so no dev server is needed.

```bash
npm run test:e2e         # run headless
npm run test:e2e:ui      # interactive UI mode
npm run test:e2e:report  # open the last HTML report
```

**Visual regression tests** are tagged `@visual` and cover the main screens (list in [`docs/features/visual-regression.md`](docs/features/visual-regression.md)). They are skipped locally and only run in CI, because screenshots differ between operating systems. Baselines exist for Chromium only (the tests are skipped on Firefox and WebKit) and live in `e2e/__screenshots__/chromium/`. They must be generated on Linux. To update them after an intentional UI change:

1. Add the `update-snapshots` label to the PR: `CI / e2e` runs again with `--update-snapshots` and always passes.
2. Download the `playwright-report` artifact of that run and check the new images by eye.
3. Copy the changed PNGs from `e2e/__screenshots__/chromium/` of the artifact into the same folder of the branch and commit them.
4. Remove the label, or the job keeps rewriting the baselines and can never fail.

Pixels are compared with Playwright's default `threshold` of 0.2, so a very small change of tone between two light colours is not caught. A test also passes while at most 1% of the pixels differ (`maxDiffPixelRatio` in `playwright.config.ts`), so a change of a few pixels is not caught either.

## Building

```bash
npm run build            # type-check (tsc) + production build → dist/
npm run preview          # serve dist/ locally
```

Deployment is handled by Vercel's Git integration: every PR gets a preview deployment, and `main` deploys to production.

## Code quality

```bash
npm run lint             # ESLint
npm run format           # Prettier, write
npm run format:check     # Prettier, check only
```

A **Husky pre-commit hook** runs `lint-staged`, which lints and formats staged files on every commit.

**CI (GitHub Actions)** runs on every PR and every push to `staging` and `main`:

- `CI / changes`: decides what runs. A PR that touches only `docs/`, `.claude/` or `*.md` skips `quality` and `e2e`; pushes and changes to the workflows run everything
- `CI / quality`: lint, format check, build and unit tests with coverage
- `CI / e2e`: Playwright on Chromium for PRs and on all three browsers for pushes (the visual tests run on Chromium only)
- `CI / audit`: `npm audit --audit-level=high` (dev dependencies included), weekly and when `package.json` or the lockfile change
- `CI / ci-success`: the single required check; a skipped job counts as success, a failed or cancelled one fails it
- `E2E / e2e-preview`: the same suite, without the visual tests, on every successful Vercel preview deployment of a branch of this repository (Dependabot excluded)

Dependabot opens weekly dependency update PRs.

## Project structure

```
api/                      Vercel serverless functions
  _lib/
    sentry.ts             Sentry init, withSentry() and the Express errorHandler
  auth/
    [...path].ts          Catch-all function: serves every /api/auth/* URL
    _app.ts               Express app of the auth domain
    _router.ts            Routes of the auth domain
    _routes/              One handler (+ test) per endpoint
  health.ts               GET /api/health
  sentry-test.ts          GET /api/sentry-test
docs/api/                 API documentation: index, template, one file per endpoint, OpenAPI spec
scripts/swagger-dev.mjs   Local-only Swagger UI server (npm run docs:api)
e2e/                      Playwright tests
  __screenshots__/        Visual regression baselines (generated on Linux)
public/                   Static assets served as-is (empty for now)
src/                      React app
  main.tsx                Entry point, mounts <App /> into #root
  App.tsx                 Root component
  App.test.tsx            Unit test for App
  setupTests.ts           Vitest setup (jest-dom matchers)
  lib/
    sentry.ts             Sentry init + /?sentry-test=1 test error (not in production)
  types/
    database.types.ts     Generated Supabase types (empty until you run `supabase gen types`)
supabase/
  config.toml             Supabase CLI configuration
  migrations/             SQL migrations: tables, signup trigger, RLS policies
.github/
  workflows/              CI and E2E pipelines
  ISSUE_TEMPLATE/         Epic, user story and technical task templates
  dependabot.yml          Dependency update schedule
.husky/                   Git hooks (pre-commit → lint-staged)
index.html                Vite HTML entry
.env.example              Template for .env.local
.nvmrc                    Node version
```

## API documentation

Each endpoint in `api/` is documented in [`docs/api/`](docs/api/), and the [API index](docs/api/README.md) lists all of them.

**When you add or change an endpoint:** copy [`docs/api/_TEMPLATE.md`](docs/api/_TEMPLATE.md), fill in every section, add a row to the index and update [`docs/api/openapi.yaml`](docs/api/openapi.yaml) in the same PR.

## Security

To report a vulnerability, read [`SECURITY.md`](SECURITY.md) and use the private form it links to. Do not open a public issue.

## Closing the site

When the API or Supabase is down, or the site is closed on purpose, users see one page, "We'll be back soon" (details: [`docs/features/service-unavailable.md`](docs/features/service-unavailable.md)). Three switches, from the slowest to the fastest:

- `MAINTENANCE_MODE=true` on **Production** (Vercel → Environment Variables): every endpoint of `api/` answers 503, except `GET /api/health`. It needs a redeploy: use it for planned work.
- The Firewall rules `Maintenance redirect` and `Maintenance API` (Vercel → Firewall → Rules, kept disabled): they close pages and API at once, with no redeploy. Pages go to the static [`maintenance.html`](maintenance.html).
- Attack Mode or an IP block of the Firewall: for hostile traffic, not for closing the site.

The step-by-step instructions are in the incident runbook (`docs/dev/incident-runbook.md`, local and not tracked in git). The status page will be linked here when it exists ([#294](https://github.com/Alessia-C/Careme/issues/294)).

## Troubleshooting

| Problem                                                        | Fix                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run lint` fails with a syntax or engine error             | Your Node version is too old. Switch to Node 22 (`nvm use`).                                                                                                                                                                                                       |
| `/api/...` returns 404                                         | You are on `npm run dev`. Use `vercel dev` instead.                                                                                                                                                                                                                |
| `/api/...` returns 503 and the app shows "We'll be back soon"  | `MAINTENANCE_MODE` is set in `.env.local`. Empty it and restart `vercel dev`: it reads the variables only at start.                                                                                                                                                |
| An endpoint using Supabase returns `500 Internal server error` | Check that the Supabase variables are set and restart `vercel dev` if you changed them. Check that no migration is pending with `supabase migration list`.                                                                                                         |
| `supabase link` / `db push` fails with an authentication error | Run `supabase login` again and use the database password from **Project Settings → Database**.                                                                                                                                                                     |
| `npm run lint` / `npm test` hang on macOS                      | The project is in an iCloud-synced folder (Desktop/Documents) and some `node_modules` files have been evicted. Move the project outside iCloud (e.g. `~/dev`), delete `node_modules` and run `npm ci`. Also check you are on Node 22.13+ (see [`.nvmrc`](.nvmrc)). |
| E2E: `Executable doesn't exist`                                | Run `npx playwright install chromium firefox webkit`.                                                                                                                                                                                                              |
| E2E: port 4173 already in use                                  | Stop the running `npm run preview`, or keep it running: Playwright reuses it locally.                                                                                                                                                                              |
