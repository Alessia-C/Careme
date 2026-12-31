import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './test';
import { mockAdminSession, mockNoSession, mockSession } from './helpers';

// Automated WCAG 2 A and AA scan (issue #92). Only critical and serious
// violations fail the test: the manual checks are listed in
// docs/features/accessibility-audit.md.
async function expectNoSeriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = violations
    .filter(({ impact }) => impact === 'critical' || impact === 'serious')
    .map(({ id, impact, nodes }) => ({
      id,
      impact,
      targets: nodes.map((node) => node.target.join(' ')),
    }));
  expect(serious, 'critical/serious axe violations').toEqual([]);
}

const product = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Eye Palette',
  brand: 'MAC',
  category: 'makeup',
  status: 'new',
};
const user = {
  id: 'u1',
  first_name: 'Chiara',
  last_name: 'Rossi',
  email: 'chiara.rossi@email.com',
  role: 'user',
  status: 'active',
};

async function mockProducts(page: Page) {
  await mockSession(page);
  await page.route(
    (url) => url.pathname === '/api/products',
    (route) =>
      route.fulfill({ status: 200, json: { products: [product], total: 1 } }),
  );
  await page.route(
    (url) => url.pathname === `/api/products/${product.id}`,
    (route) =>
      route.fulfill({
        status: 200,
        json: { product: { ...product, note: 'Warm Neutrals' } },
      }),
  );
}

async function mockAccount(page: Page) {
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
}

async function mockUsers(page: Page) {
  await mockAdminSession(page);
  await page.route(
    (url) => url.pathname === '/api/users',
    (route) =>
      route.fulfill({ status: 200, json: { users: [user], total: 1 } }),
  );
  await page.route(
    (url) => url.pathname === `/api/users/${user.id}`,
    (route) => route.fulfill({ status: 200, json: { user } }),
  );
}

// `field` is a label that tells the page is ready (same pages as visual.spec).
const RESET_LINK =
  '/reset-password#access_token=access-e2e&refresh_token=refresh-e2e';
const publicPages = [
  { name: 'login', path: '/login', field: 'Email*' },
  { name: 'signup', path: '/signup', field: 'First Name*' },
  { name: 'forgot password', path: '/forgot-password', field: 'Email*' },
  { name: 'reset password', path: RESET_LINK, field: 'New Password*' },
];

for (const { name, path, field } of publicPages) {
  test(`${name} page has no serious a11y violations`, async ({ page }) => {
    await mockNoSession(page);
    await page.goto(path);
    await expect(page.getByLabel(field)).toBeVisible();
    await expectNoSeriousViolations(page);
  });
}

// maintenance.html is static: no mock needed. It must stay usable when the app
// is down, so it may not depend on anything outside our own origin.
test('maintenance page has no serious a11y violations and no external request', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? '').origin;
  const foreign: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    // The Vercel toolbar on previews is not part of the page.
    if (url.startsWith('data:') || new URL(url).hostname === 'vercel.live') {
      return;
    }
    if (new URL(url).origin !== origin) foreign.push(url);
  });

  await page.goto('/maintenance.html');
  await expect(
    page.getByRole('heading', { level: 1, name: "We'll be back soon" }),
  ).toBeVisible();

  await expectNoSeriousViolations(page);
  expect(foreign).toEqual([]);
});

test('privacy policy modal has no serious a11y violations', async ({
  page,
}) => {
  await mockNoSession(page);
  await page.goto('/signup');
  await page.getByRole('button', { name: 'Privacy Policy' }).first().click();
  await expect(
    page.getByRole('dialog', { name: 'Privacy Policy' }),
  ).toBeVisible();
  await expectNoSeriousViolations(page);
});

test('privacy policy modal opened from the profile drawer has no serious a11y violations', async ({
  page,
}) => {
  await mockProducts(page);
  await mockAccount(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Your profile (Jane Doe)' }).click();
  const drawer = page.getByRole('dialog', { name: 'Your Profile' });
  await expect(drawer.getByText('jane@example.com')).toBeVisible();
  await drawer.getByRole('button', { name: 'Privacy Policy' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Privacy Policy' }),
  ).toBeVisible();
  await expectNoSeriousViolations(page);
});

test('product list has no serious a11y violations', async ({ page }) => {
  await mockProducts(page);
  await page.goto('/');
  await expect(page.getByText('Eye Palette')).toBeVisible();
  await expectNoSeriousViolations(page);
});

test('product detail drawer has no serious a11y violations', async ({
  page,
}) => {
  await mockProducts(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Detail Eye Palette' }).click();
  await expect(page.getByRole('dialog', { name: 'Eye Palette' })).toContainText(
    'Warm Neutrals',
  );
  await expectNoSeriousViolations(page);
});

test('add product drawer has no serious a11y violations', async ({ page }) => {
  await mockProducts(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Add product' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add Product' });
  await expect(drawer).toBeVisible();
  // The warning that describes the note: axe cannot tell it is linked.
  await expect(drawer.getByLabel('Note')).toHaveAccessibleDescription(
    /sensitive data/i,
  );
  await expectNoSeriousViolations(page);
});

test('product update drawer has no serious a11y violations', async ({
  page,
}) => {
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
  await expectNoSeriousViolations(page);
});

test('profile drawer has no serious a11y violations', async ({ page }) => {
  await mockProducts(page);
  await mockAccount(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Your profile (Jane Doe)' }).click();
  const drawer = page.getByRole('dialog', { name: 'Your Profile' });
  await expect(drawer.getByText('jane@example.com')).toBeVisible();
  await expectNoSeriousViolations(page);
});

test('user list has no serious a11y violations', async ({ page }) => {
  await mockUsers(page);
  await page.goto('/');
  await expect(page.getByRole('row', { name: /Chiara Rossi/ })).toBeVisible();
  await expectNoSeriousViolations(page);
});

test('user detail drawer has no serious a11y violations', async ({ page }) => {
  await mockUsers(page);
  await page.goto('/');
  await page
    .getByRole('button', { name: 'Open details of Chiara Rossi' })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Chiara Rossi' }),
  ).toContainText('chiara.rossi@email.com');
  await expectNoSeriousViolations(page);
});
