import { test, expect } from '@playwright/test';
import { mockNoSession } from './helpers';

const PASSWORD = 'Str0ng!pass';
const LINK =
  '/reset-password#access_token=access-e2e&refresh_token=refresh-e2e';

test.beforeEach(async ({ page }) => {
  await mockNoSession(page);
});

test('requests a reset link from the login page', async ({ page }) => {
  await page.route('**/api/auth/recover', (route) =>
    route.fulfill({ status: 200, json: { message: 'ok' } }),
  );

  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  // The login page also has an "Email*" field: filling before the new page
  // renders would type into the old one.
  await expect(
    page.getByRole('heading', { name: 'Forgot password' }),
  ).toBeVisible();
  await page.getByLabel('Email*').fill('jane@example.com');
  await page.getByRole('button', { name: 'Send reset link' }).click();

  await expect(
    page.getByRole('heading', { name: 'Check your email' }),
  ).toBeVisible();
});

test('sets a new password from the emailed link', async ({ page }) => {
  let sentBody: unknown;
  await page.route('**/api/auth/reset', (route) => {
    sentBody = route.request().postDataJSON();
    return route.fulfill({
      status: 200,
      json: { message: 'Password updated' },
    });
  });

  await page.goto(LINK);
  // The tokens leave the address bar as soon as the page opens.
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel('New Password*').fill(PASSWORD);
  await page.getByLabel('Confirm Password*').fill(PASSWORD);
  await page.getByRole('button', { name: 'Reset password' }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Your password has been reset')).toBeVisible();
  expect(sentBody).toEqual({
    accessToken: 'access-e2e',
    refreshToken: 'refresh-e2e',
    password: PASSWORD,
  });
});

test('offers a new link when the link is not usable', async ({ page }) => {
  await page.goto('/reset-password#error=access_denied');

  await expect(page.getByRole('alert')).toContainText(
    'This link is no longer valid',
  );
  await page.getByRole('link', { name: 'Request a new link' }).click();

  await expect(page).toHaveURL(/\/forgot-password$/);
});
