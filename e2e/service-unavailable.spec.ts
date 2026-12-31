import { test, expect } from './test';
import { mockEmptyProducts, mockSession } from './helpers';

const UNAVAILABLE_TITLE = "We'll be back soon";

test('a 503 while the session is restored shows the unavailable page', async ({
  page,
}) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );

  await page.goto('/');

  await expect(
    page.getByRole('heading', { level: 1, name: UNAVAILABLE_TITLE }),
  ).toBeVisible();
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('link')).toHaveCount(0);
});

test('a 503 on the login shows the unavailable page', async ({ page }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 401, json: { message: 'No session' } }),
  );
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.goto('/login');
  await page.getByLabel('Email*').fill('jane@example.com');
  await page.getByLabel('Password*', { exact: true }).fill('Str0ng!pass');

  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: UNAVAILABLE_TITLE }),
  ).toBeVisible();
});

test('a 503 from the products replaces the app', async ({ page }) => {
  await mockSession(page);
  await page.route('**/api/products*', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );

  await page.goto('/');

  await expect(
    page.getByRole('heading', { level: 1, name: UNAVAILABLE_TITLE }),
  ).toBeVisible();
});

test('a 500 from the products does not show the unavailable page', async ({
  page,
}) => {
  await mockSession(page);
  await page.route('**/api/products*', (route) =>
    route.fulfill({ status: 500, json: {} }),
  );

  await page.goto('/');

  await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: UNAVAILABLE_TITLE }),
  ).toHaveCount(0);
});

test('an unknown path shows "Page not found"', async ({ page }) => {
  await mockEmptyProducts(page);
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 401, json: { message: 'No session' } }),
  );

  await page.goto('/nowhere');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Page not found' }),
  ).toBeVisible();
});
