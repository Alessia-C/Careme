import { test, expect } from './test';
import { captchaForms } from './captcha-forms';
import { mockNoSession } from './helpers';

// The first visit must set nothing and talk to nobody but the app itself (and
// Turnstile, see below): this
// is why Careme needs no cookie banner (docs/features/cookies.md).
//
// On a Vercel preview, Vercel adds things that are not the app's: the
// _vercel_jwt cookie (set when the global setup passes the bypass secret) and
// the Preview Comments toolbar, an iframe from vercel.live that makes requests
// and sets its own cookie. Production has neither. Only those are ignored: any
// other host or cookie still fails the test.
const VERCEL_PREVIEW_HOST = 'vercel.live';
// The captcha of login, signup and recover (issue #303) loads its script and its
// iframe from Cloudflare: the only third party of the app, listed in
// docs/features/cookies.md. The cookie and storage checks below still apply.
const TURNSTILE_HOST = 'challenges.cloudflare.com';
const VERCEL_BYPASS_COOKIE = '_vercel_jwt';
// The same toolbar writes these sessionStorage keys once it has loaded, which
// happens while the test waits for the captcha token. Exact names, so any other
// key still fails the test.
const VERCEL_TOOLBAR_SESSION_KEYS = [
  'vc-dt-src',
  'vc-mfe-session-cleared',
  '__vtkb-hide-key',
];

test('a first visit sets no cookie, no storage and calls no third party', async ({
  page,
  baseURL,
}) => {
  await mockNoSession(page);
  const origin = new URL(baseURL ?? '').origin;
  const foreign: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    const { origin: requestOrigin, hostname } = new URL(url);
    if (hostname === VERCEL_PREVIEW_HOST || hostname === TURNSTILE_HOST) return;
    if (requestOrigin !== origin) foreign.push(url);
  });

  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  // The widget keeps its iframe in a closed shadow root. It has finished when
  // it gives a token, which enables the button: only then is what it sets part
  // of the checks below.
  const [login] = captchaForms;
  await login.fill(page);
  await expect(page.getByRole('button', { name: login.submit })).toBeEnabled();

  const cookies = (await page.context().cookies()).filter(
    (cookie) =>
      cookie.name !== VERCEL_BYPASS_COOKIE &&
      cookie.domain.replace(/^\./, '') !== VERCEL_PREVIEW_HOST,
  );
  expect(cookies).toEqual([]);
  const storage = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    databases: (await indexedDB.databases()).map((db) => db.name),
  }));
  storage.session = storage.session.filter(
    (key) => !VERCEL_TOOLBAR_SESSION_KEYS.includes(key),
  );
  expect(storage).toEqual({ local: [], session: [], databases: [] });
  expect(foreign).toEqual([]);
});

test('no consent dialog appears on a first visit', async ({ page }) => {
  await mockNoSession(page);

  await page.goto('/login');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /accept|reject|cookies/i }),
  ).toHaveCount(0);
});
