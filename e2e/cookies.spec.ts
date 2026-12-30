import { test, expect } from './test';
import { mockNoSession } from './helpers';

// The first visit must set nothing and talk to nobody but the app itself: this
// is why Careme needs no cookie banner (docs/features/cookies.md).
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
    if (new URL(url).origin !== origin) foreign.push(url);
  });

  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

  // On a protected preview Vercel sets _vercel_jwt when the global setup passes
  // the bypass secret: the cookie is Vercel's, not the app's. Any other cookie
  // still fails the test.
  const cookies = await page.context().cookies();
  expect(cookies.filter((cookie) => cookie.name !== '_vercel_jwt')).toEqual([]);
  const storage = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    databases: (await indexedDB.databases()).map((db) => db.name),
  }));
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
