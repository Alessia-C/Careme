# Cookies and browser storage

The inventory of the cookies and browser storage Careme uses, and the decision that it needs no cookie consent banner.

|               |                                                                   |
| ------------- | ----------------------------------------------------------------- |
| **Status**    | Stable                                                            |
| **Issue**     | [#298](https://github.com/Alessia-C/Careme/issues/298)            |
| **Users**     | Anonymous, logged-in user, Admin                                  |
| **Pages**     | None (a section of the [privacy policy](privacy-policy.md) modal) |
| **Endpoints** | None (the cookies are set by the auth endpoints)                  |

## Behavior

- The privacy policy modal has a "Cookies and browser storage" section: the two session cookies, what they are for and how long they last, and a statement that there is nothing to accept.
- There is no cookie banner and no consent choice.
- A first visit sets no cookie and writes nothing to `localStorage`, `sessionStorage` or IndexedDB. Cookies appear only after login or signup confirmation, set by the API.
- The only third party is Cloudflare Turnstile, the captcha of `/login`, `/signup` and `/forgot-password` ([#303](https://github.com/Alessia-C/Careme/issues/303), see [Login](login.md#captcha)). Its script and iframe are loaded from `https://challenges.cloudflare.com` only on those pages, as a security check of the forms. No banner is added (decision confirmed by the project owner). With the public Turnstile test key the E2E test sees no cookie and no `localStorage`, `sessionStorage` or IndexedDB entry once the widget has finished. What Turnstile stores with the production key was not verified: to check before release.

## Business rules

- The full table (name, purpose, path, duration, necessary or not) is in the [personal data inventory](../legal/data-inventory.md#cookies-and-browser-storage). It is the single source: the modal summarizes it.
- The only external-looking asset, the Open Sans font, is self-hosted ([#320](https://github.com/Alessia-C/Careme/issues/320), files and license in `src/assets/fonts/`, rules in `src/styles/fonts.css`), so a first visit calls no third party. The CSP has `font-src 'self'`.
- Both cookies are first-party and strictly necessary, so consent is not required and no banner is built. Third-party cookies: none seen with the test key (see above for the production key). Sentry runs without user info and without session replay.
- If a cookie that is not strictly necessary is ever added (analytics, preferences, a third-party widget other than the Turnstile captcha), the decision no longer holds: the inventory, the modal text and this page change in the same PR, and a consent choice is built before it ships.
- The attributes of the session cookies (`HttpOnly`, `Secure`, `SameSite=Strict`, prefixes) are not touched by this feature: see [backend architecture](../architecture/backend.md).

## Data

None.

## Security and access

- Public: it needs no session and calls no endpoint.
- A `blocked` user: not applicable.

## Tests

- Unit tests: the cookie names in `api/_lib/auth.ts` must appear in the inventory, and the inventory must state the no-banner decision ([`data-inventory.test.ts`](../../shared/data-inventory.test.ts)); the cookies the login endpoint really sets must be exactly those in the inventory, with the same path ([`login.test.ts`](../../api/auth/_routes/login.test.ts)); the modal section and the absence of consent buttons ([`PrivacyPolicyModal.test.tsx`](../../src/components/PrivacyPolicyModal/PrivacyPolicyModal.test.tsx)).
- E2E tests: [`e2e/cookies.spec.ts`](../../e2e/cookies.spec.ts) checks that a first visit sets no cookie or storage, makes no third-party request other than to `challenges.cloudflare.com` (the Turnstile host; `vercel.live` on previews) and shows no consent dialog. After the widget has finished on `/login` (the button is enabled by its token) it checks again that there is no cookie, `localStorage`, `sessionStorage` or IndexedDB entry. This runs with the Turnstile test key. The cookies set after login are not checked there, because the API is mocked in E2E.

## Open decisions

- What Turnstile stores in the browser with the production key, and what Cloudflare says in its own notice, is not verified: check with the production key before release. If it stores something, the no-banner decision and the inventory must be reviewed.
- The [personal data inventory](../legal/data-inventory.md) and the modal text do not mention Cloudflare yet.

## Changelog

| Date       | Change                                              | PR      |
| ---------- | --------------------------------------------------- | ------- |
| 2026-12-30 | Cookie inventory, modal section, no-banner decision | #343    |
| 2026-12-30 | Open Sans self-hosted: no Google request (#320)     | #343    |
| 2026-12-31 | Cloudflare Turnstile as the only third party (#303) | Pending |
