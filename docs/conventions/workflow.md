# Workflow and conventions

Moved from CLAUDE.md. Read it when starting an issue, opening a PR or documenting a change.

- When adding or changing an endpoint, copy `docs/api/_TEMPLATE.md` into `docs/api/<endpoint>.md`, add a row to `docs/api/README.md` and update `docs/api/openapi.yaml` in the same PR.
- When adding or changing a user-facing feature, copy `docs/features/_TEMPLATE.md` into `docs/features/<feature-name>.md` and add a row to `docs/features/README.md` in the same PR. Feature docs are in English.

- Commit style: Conventional Commits (`feat:`, `docs:`, `test(e2e):`, `chore(deps):`); feature branches named `<issue>-mk-xxx-<slug>` (e.g. `54-mk-019-tech-zustand-store-for-session-role`, issue #54) created from `staging` and merged via PR to `staging`, the integration branch (epics have no container branch; if a feature has BE and FE issues, the BE goes to `staging` first). `main` is production and only receives PRs from `staging`, merged with a merge commit (not squash). Vercel deploys `main` to production and builds a preview for every branch, so every PR gets one (`vercel.json`); CI (with E2E, skipped on docs-only PRs; the required check is `ci-success`) runs on PRs and pushes to `staging` and `main`; the E2E suite also runs on the preview deployment of any branch of this repository, Dependabot ones excluded (`e2e-preview`).

## Workflow issue

Every issue follows these steps, in order. Do not skip the approval step.

1. **Analyze**: run `/issue <number>`, which uses the `issue-planner` agent (`.claude/agents/issue-planner.md`, read-only) on the GitHub issue number. The plan has 6 sections (files, tests first, at most 5 steps, decisions and assumptions with a security-risk line, applied standards, blocking questions) and is at most 400 words. "Applied standards" lists, for each problem the plan solves, the project standard used and its source (`CLAUDE.md`, `docs/architecture/`, `docs/conventions/`, existing migrations or helpers); external standards are not cited. If the issue touches `api/`, also run `/backend` (`backend-architect`, read-only) to design the endpoint. If it touches `src/`, also run `/frontend` (`frontend-architect`, read-only) to design the page, component or hook. Their output goes into the plan.
2. **Approve**: present the plan and stop. Do not edit or create any file until the user explicitly approves the plan. Open questions in the plan must be answered first.
3. **Implement**: on a branch `<issue>-mk-xxx-<slug>` from `staging`, following the approved plan, one step at a time ("implement only step N of the approved plan, touch nothing else"). For each step: write the tests first, run them and show that they fail; implement the minimum that makes them pass, reusing existing code; run lint, type check (`npm run build`) and the full test suite; answer in at most 3 lines (what changed, what was reused, what is left out). If the plan changes during implementation, stop and ask again.
4. **Document**: run `/docs <number>` (`docs-writer`, writes only under `docs/features/` and `docs/api/`). Review the docs in the PR like any other change.
5. **Verify**: run `/quality-check` (`code-quality-reviewer`, read-only; it reviews the diff with a clean context against the issue's acceptance criteria and answers with an OK / KO table), then `npm run lint`, `npm run format:check`, `npm run build` and `npm test`. If the change touches `api/`, `supabase/`, auth, RLS, env vars or dependencies, also run `/security-audit` (`security-auditor`, read-only). If the change touches the UI (`src/pages/`, `src/components/`, `src/routes/`), also run `/a11y-audit` (`accessibility-auditor`, read-only) and `/perf-check` (`frontend-performance-auditor`, read-only). If the change touches `api/`, also run `/backend` to review the implemented endpoint. If it touches `src/`, also run `/frontend` to review the code.
6. **Ship**: commit with Conventional Commits and open the PR to `staging`. A PR to `staging` must get a Vercel preview deployment, as a PR to `main` does: check that the preview is built before asking for a review. Releases go through a PR from `staging` to `main` (merge commit). After a release, open a PR from `main` to `staging` and merge it with a merge commit before merging anything else into `staging`. If `staging` has already moved, that PR is out of date and cannot be merged: create a branch from `staging`, merge `main` into it, open the PR from that branch and merge it with a merge commit too. Commit and push only when the user asks.

## Release checklist

A release publishes what is on `main` as version `X.Y.Z` (semver, the same version as `package.json`). Tags are annotated and match the GitHub Release name (`vX.Y.Z`).

1. **Bump**: in a PR to `staging`, set `version` in `package.json` to `X.Y.Z` (and `package-lock.json`, if it changes). Merge it to `staging` before opening the release PR, so `main` carries the bumped version.
2. **Verify staging**: CI and E2E are green on `staging`, and the Vercel preview of the last PR has been checked.
3. **Release PR**: open a PR from `staging` to `main` and merge it with a merge commit (not squash).
4. **Tag**: on the merge commit now at the head of `main`, create an annotated tag `vX.Y.Z` and push it. Check that `git rev-parse vX.Y.Z` points to the same commit as `origin/main`.
5. **GitHub Release**: create a release from tag `vX.Y.Z` with a short summary of the changes (one line per feature or fix, as in `v0.4.0`).
6. **Sync**: open a PR from `main` to `staging` and merge it with a merge commit, as described in step 6 of the workflow above, before merging anything else into `staging`.

If a release is wrong, do not move or delete a published tag: fix the problem with a new patch release (`X.Y.Z+1`).
