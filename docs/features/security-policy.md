# Security policy

Gives people a private way to report a vulnerability and turns on the free GitHub security features of the public repository. The report goes through GitHub private vulnerability reporting, so no personal contact appears in the repository.

|               |                                                                                    |
| ------------- | ---------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                        |
| **Issue**     | [#305](https://github.com/Alessia-C/Careme/issues/305)                             |
| **Users**     | Anonymous (anyone who finds a vulnerability), maintainer                           |
| **Pages**     | None (the policy is [`SECURITY.md`](../../SECURITY.md), shown in the Security tab) |
| **Endpoints** | None                                                                               |

## Behavior

1. Someone who finds a vulnerability opens the **Security** tab of the repository, or follows the link in the [README](../../README.md#security), and reads [`SECURITY.md`](../../SECURITY.md).
2. They press **Report a vulnerability** and fill in the private form. Only the maintainer can read the report.
3. The maintainer reads the report, assesses it and, if it is confirmed, fixes it on a best-effort basis (no SLA, no bug bounty).
4. Dependabot and secret scanning raise alerts in the Security tab on their own; Dependabot security updates open pull requests to `staging`.

## Business rules

- A vulnerability is never reported in a public issue, pull request or discussion.
- Only the latest release on `main` receives security fixes.
- `SECURITY.md`, the README and the docs contain no personal email and no personal name. The GitHub handle appears only in repository URLs. Example addresses use `example.com`.
- The commit email of the maintainer should be the GitHub noreply address. This is a personal Git setting, outside the repository. Commits already pushed keep the old email; rewriting the history is out of scope.
- An alert is either closed by a fix or dismissed with a recorded reason.

## Data

None. No table and no migration.

Repository settings (they are not in the repository, so they are checked with `gh api repos/Alessia-C/Careme --jq .security_and_analysis` and the Security tab). That call does not list Dependabot alerts and private vulnerability reporting: the first is checked with `gh api repos/Alessia-C/Careme/vulnerability-alerts` (`204` means enabled) and the second with `gh api repos/Alessia-C/Careme/private-vulnerability-reporting` (`{"enabled":true}`):

| Setting                         | State                  |
| ------------------------------- | ---------------------- |
| Private vulnerability reporting | Enabled                |
| Dependabot alerts               | Enabled                |
| Dependabot security updates     | Enabled                |
| Secret scanning                 | Enabled                |
| Secret scanning push protection | Enabled                |
| CodeQL default setup            | Not enabled (optional) |

[`.github/dependabot.yml`](../../.github/dependabot.yml) sets `target-branch: staging`. The security update pull requests follow it, so it needed no change.

## Security and access

- Reports and draft advisories are visible only to the maintainers of the repository.
- A maintainer who opens the report link sees the form for a draft advisory, not the reporter's form. The notification and the reporter's form can only be tried from an account without write access.
- Do not paste in a report, or in an alert dismissal, the secrets found by secret scanning.
- No change to RLS, to `role` or `status`, to migrations or to dependencies.

## Tests

- Unit tests: [`scripts/security-policy.test.ts`](../../scripts/security-policy.test.ts) checks that the README links `SECURITY.md`, that `SECURITY.md` has the form link and its four sections, and that `SECURITY.md`, the README and every Markdown file in `docs/` have no personal email and no personal name.
- E2E tests: None.
- Manual checks: the settings above with `gh api`; the **Report a vulnerability** button on the public Security policy page (seen without signing in).

## Open decisions

- The test report sent to the maintainer is not verified: it needs a second GitHub account without write access, and none is available. To redo at the first real report, or with a trusted person. Until then, check that the maintainer receives security notifications (Watch → Custom → Security alerts).
- Alerts of the first scan: 59 from Dependabot (43 open, 16 closed automatically by GitHub), all in `package-lock.json` and all for development dependencies (`npm audit --omit=dev` reports 0). Secret scanning raised none. The open ones wait for the Dependabot security pull requests; those still open afterwards are dismissed one by one with a reason.
- The incident runbook ([#292](https://github.com/Alessia-C/Careme/issues/292), still open) must link `SECURITY.md` and say who reads the reports.
- [#290](https://github.com/Alessia-C/Careme/issues/290) and [#296](https://github.com/Alessia-C/Careme/issues/296) are dependencies of the issue.

## Changelog

| Date       | Change                                                      | PR        |
| ---------- | ----------------------------------------------------------- | --------- |
| 2026-12-29 | `SECURITY.md` added and linked from the README              | #331      |
| 2026-12-29 | GitHub security features enabled, test and feature document | #<number> |
