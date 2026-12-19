import type { Page } from '@playwright/test';
import { test, expect } from './test';
import { mockAdminSession, mockNoSession, mockSession } from './helpers';

// The baselines exist for Chromium only (docs/features/visual-regression.md).
test.skip(
  ({ browserName }) => browserName !== 'chromium',
  'Visual baselines are Chromium only',
);

// Fixed data without dates: a screenshot never changes between runs.
const products = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Eye Palette',
    brand: 'MAC',
    category: 'makeup',
    status: 'new',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Hydrating Serum',
    brand: 'The Ordinary',
    category: 'skincare',
    status: 'used',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Lip Gloss',
    brand: 'Fenty Beauty',
    category: 'makeup',
    status: 'finished',
  },
];
const [palette] = products;
const paletteDetail = {
  ...palette,
  note: 'Warm Neutrals, best seller palette',
};

const users = [
  {
    id: 'u1',
    first_name: 'Chiara',
    last_name: 'Rossi',
    email: 'chiara.rossi@email.com',
    role: 'user',
    status: 'active',
  },
  {
    id: 'u2',
    first_name: 'Marco',
    last_name: 'Bianchi',
    email: 'marco.bianchi@email.com',
    role: 'admin',
    status: 'blocked',
  },
];

async function mockProducts(page: Page) {
  await mockSession(page);
  await page.route(
    (url) => url.pathname === '/api/products',
    (route) =>
      route.fulfill({
        status: 200,
        json: { products, total: products.length },
      }),
  );
  await page.route(
    (url) => url.pathname === `/api/products/${palette.id}`,
    (route) => route.fulfill({ status: 200, json: { product: paletteDetail } }),
  );
}

async function mockUsers(page: Page) {
  await mockAdminSession(page);
  await page.route(
    (url) => url.pathname === '/api/users',
    (route) =>
      route.fulfill({ status: 200, json: { users, total: users.length } }),
  );
  await page.route(
    (url) => url.pathname === '/api/users/u1',
    (route) => route.fulfill({ status: 200, json: { user: users[0] } }),
  );
}

// Public pages. `/` is protected and just redirects to /login. The reset page
// needs the tokens of the emailed link, or it shows the "link no longer valid"
// state instead of the form. `field` is a label that tells the page is ready.
const RESET_LINK =
  '/reset-password#access_token=access-e2e&refresh_token=refresh-e2e';
const publicPages = [
  { name: 'login', path: '/login', field: 'Email*' },
  { name: 'signup', path: '/signup', field: 'First Name*' },
  { name: 'forgot-password', path: '/forgot-password', field: 'Email*' },
  { name: 'reset-password', path: RESET_LINK, field: 'New Password*' },
];

for (const { name, path, field } of publicPages) {
  test(`${name} page visual baseline @visual`, async ({ page }) => {
    await mockNoSession(page);
    await page.goto(path);
    await expect(page.getByLabel(field)).toBeVisible();
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  });
}

test('product list visual baseline @visual', async ({ page }) => {
  await mockProducts(page);
  await page.goto('/');
  await expect(page.getByText('Hydrating Serum')).toBeVisible();
  await expect(page).toHaveScreenshot('product-list.png', { fullPage: true });
});

test('product detail visual baseline @visual', async ({ page }) => {
  await mockProducts(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Detail Eye Palette' }).click();
  const drawer = page.getByRole('dialog', { name: 'Eye Palette' });
  await expect(drawer).toContainText('Warm Neutrals, best seller palette');
  await expect(page).toHaveScreenshot('product-detail.png');
});

test('product update visual baseline @visual', async ({ page }) => {
  await mockProducts(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Detail Eye Palette' }).click();
  await page
    .getByRole('dialog', { name: 'Eye Palette' })
    .getByRole('button', { name: 'Update' })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Update Product' }),
  ).toBeVisible();
  await expect(page).toHaveScreenshot('product-update.png');
});

test('profile visual baseline @visual', async ({ page }) => {
  await mockProducts(page);
  await page.route(
    (url) => url.pathname === '/api/account',
    (route) =>
      route.fulfill({
        status: 200,
        json: {
          account: {
            first_name: 'Jane',
            last_name: 'Doe',
            email: 'jane@example.com',
          },
        },
      }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Your profile (Jane Doe)' }).click();
  const drawer = page.getByRole('dialog', { name: 'Your Profile' });
  await expect(drawer.getByText('jane@example.com')).toBeVisible();
  await expect(page).toHaveScreenshot('profile.png');
});

test('user list visual baseline @visual', async ({ page }) => {
  await mockUsers(page);
  await page.goto('/');
  await expect(page.getByRole('row', { name: /Chiara Rossi/ })).toBeVisible();
  await expect(page).toHaveScreenshot('user-list.png', { fullPage: true });
});

test('user detail visual baseline @visual', async ({ page }) => {
  await mockUsers(page);
  await page.goto('/');
  await page
    .getByRole('button', { name: 'Open details of Chiara Rossi' })
    .click();
  const drawer = page.getByRole('dialog', { name: 'Chiara Rossi' });
  await expect(drawer).toContainText('chiara.rossi@email.com');
  await expect(page).toHaveScreenshot('user-detail.png');
});

test('user update visual baseline @visual', async ({ page }) => {
  await mockUsers(page);
  await page.goto('/');
  await page
    .getByRole('button', { name: 'Open details of Chiara Rossi' })
    .click();
  await page
    .getByRole('dialog', { name: 'Chiara Rossi' })
    .getByRole('button', { name: 'Update' })
    .click();
  await expect(page.getByRole('dialog', { name: 'Update User' })).toBeVisible();
  await expect(page).toHaveScreenshot('user-update.png');
});
