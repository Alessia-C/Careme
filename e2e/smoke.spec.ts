import { test, expect } from './test';
import { mockNoSession } from './helpers';

test('la homepage si carica', async ({ page }) => {
  await mockNoSession(page);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const response = await page.goto('/');
  expect(response?.ok()).toBeTruthy();

  await expect(page).toHaveTitle(/.+/);
  await expect(page.locator('body')).toBeVisible();
  await expect(page).toHaveTitle(/Careme/i);
  expect(errors).toEqual([]);
});

test('the Sentry test error cannot be triggered in a build', async ({
  page,
}) => {
  // Preview deployments keep the hook on purpose.
  test.skip(!!process.env.E2E_BASE_URL, 'runs against the local build only');
  await mockNoSession(page);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/?sentry-test=1');
  await expect(page.getByRole('heading').first()).toBeVisible();

  expect(errors).toEqual([]);
});
