import { test, expect, type Page } from '@playwright/test';
import { loggedInSession } from './helpers';

const makeUsers = (count: number, start = 0) =>
  Array.from({ length: count }, (_, index) => ({
    id: `u${start + index}`,
    first_name: `Name${start + index}`,
    last_name: 'Rossi',
    email: `user${start + index}@email.com`,
    role: 'user',
    status: 'active',
  }));

// Fake API with a logged-in admin. `answer` builds the response of every
// GET /api/users from its query string, so no real data is touched.
async function mockApi(
  page: Page,
  answer: (params: URLSearchParams) => { users: unknown[]; total: number },
) {
  const requests: string[] = [];

  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...loggedInSession,
        user: { ...loggedInSession.user, role: 'admin' },
      },
    }),
  );
  await page.route(
    (url) => url.pathname === '/api/users',
    (route) => {
      const { searchParams } = new URL(route.request().url());
      requests.push(searchParams.toString());
      return route.fulfill({ status: 200, json: answer(searchParams) });
    },
  );

  return requests;
}

// A fake database of `total` users, answered a page at a time like the API.
const pagesOf = (total: number) => (params: URLSearchParams) => {
  const offset = Number(params.get('offset'));
  const limit = Number(params.get('limit'));
  const count = Math.max(0, Math.min(limit, total - offset));
  return { users: makeUsers(count, offset), total };
};

test('the admin home lists the users with their details', async ({ page }) => {
  await mockApi(page, () => ({
    users: [
      {
        id: 'u1',
        first_name: 'Chiara',
        last_name: 'Rossi',
        email: 'chiara.rossi@email.com',
        role: 'admin',
        status: 'blocked',
      },
    ],
    total: 1,
  }));

  await page.goto('/');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Users list' }),
  ).toBeVisible();
  const row = page.getByRole('row', { name: /Chiara Rossi/ });
  await expect(row).toContainText('chiara.rossi@email.com');
  await expect(row).toContainText('Admin');
  await expect(row).toContainText('Blocked');
});

test('Next and Previous move between the pages', async ({ page }) => {
  const requests = await mockApi(page, pagesOf(25));

  await page.goto('/');
  await expect(page.getByText('Page 1 of 3')).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(11);

  await page.getByRole('button', { name: 'Next' }).click();

  await expect(page.getByText('Page 2 of 3')).toBeVisible();
  await expect(page.getByText('Name10 Rossi')).toBeVisible();
  expect(requests.at(-1)).toBe('offset=10&limit=10');

  await page.getByRole('button', { name: 'Previous' }).click();

  await expect(page.getByText('Page 1 of 3')).toBeVisible();
  await expect(page.getByText('Name0 Rossi')).toBeVisible();
});

test('the page size changes the pages and starts from the first', async ({
  page,
}) => {
  const requests = await mockApi(page, pagesOf(25));
  await page.goto('/');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Page 2 of 3')).toBeVisible();

  await page.getByLabel('Users per page').selectOption('5');

  await expect(page.getByText('Page 1 of 5')).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(6);
  expect(requests.at(-1)).toBe('offset=0&limit=5');
});

test('there is no pagination when everything fits in one page', async ({
  page,
}) => {
  await mockApi(page, pagesOf(3));

  await page.goto('/');

  await expect(page.getByRole('row')).toHaveCount(4);
  await expect(
    page.getByRole('navigation', { name: 'Users pages' }),
  ).toHaveCount(0);
});
