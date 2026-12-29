# Security policy

Careme is a study project maintained by one person. Security reports are welcome and handled on a best-effort basis: there is no SLA and no bug bounty.

## Supported versions

Only the latest release on `main` (the version in `package.json`) receives security fixes. Other branches, previews and older releases are not supported.

## Reporting a vulnerability

Do not open a public issue, pull request or discussion for a vulnerability.

Use the private form: [Report a vulnerability](https://github.com/Alessia-C/Careme/security/advisories/new). Only the maintainer can read the report.

Please include:

- what is affected (endpoint, page, migration or setting) and the version or commit;
- the steps to reproduce it, or a proof of concept;
- the impact you expect (for example, reading another user's products or changing a role);
- whether you have already told anyone else.

Do not include real personal data, and do not test with accounts that are not yours.

## What to expect

- You get an acknowledgement when the report is read, with no guaranteed delay.
- The report is assessed and, if it is confirmed, fixed on a best-effort basis. You are told when the fix is released.
- Credit in the advisory is given if you want it.

## Out of scope

- Denial of service, load testing and automated scanning that floods the deployment.
- Social engineering, phishing and physical attacks.
- Vulnerabilities in third-party services (Supabase, Vercel, GitHub): report them to the vendor.
- Missing best-practice headers or settings with no demonstrable impact.
