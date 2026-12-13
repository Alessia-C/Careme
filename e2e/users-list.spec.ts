import type { Page } from '@playwright/test';
import { test, expect } from './test';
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
  const footer = page.getByRole('navigation', { name: 'Table pagination' });
  await expect(footer).toContainText('1–10 of 25');
  await expect(page.getByRole('row')).toHaveCount(11);

  await page.getByRole('button', { name: 'Next page' }).click();

  await expect(footer).toContainText('11–20 of 25');
  await expect(page.getByText('Name10 Rossi')).toBeVisible();
  expect(requests.at(-1)).toBe('offset=10&limit=10');

  await page.getByRole('button', { name: 'Previous page' }).click();

  await expect(footer).toContainText('1–10 of 25');
  await expect(page.getByText('Name0 Rossi')).toBeVisible();
});

test('the page size changes the pages and starts from the first', async ({
  page,
}) => {
  const requests = await mockApi(page, pagesOf(25));
  await page.goto('/');
  const footer = page.getByRole('navigation', { name: 'Table pagination' });
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(footer).toContainText('11–20 of 25');

  await page.getByLabel('Rows per page').selectOption('5');

  await expect(footer).toContainText('1–5 of 25');
  await expect(page.getByRole('row')).toHaveCount(6);
  expect(requests.at(-1)).toBe('offset=0&limit=5');
});

test('searching filters the list from the first page and clearing restores it', async ({
  page,
}) => {
  const requests = await mockApi(page, (params) => {
    if (params.get('search') === 'name3') {
      return { users: makeUsers(1, 3), total: 1 };
    }
    return pagesOf(25)(params);
  });
  await page.goto('/');
  const footer = page.getByRole('navigation', { name: 'Table pagination' });
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(footer).toContainText('11–20 of 25');

  const search = page.getByRole('searchbox', {
    name: 'Search users by name or email',
  });
  await search.fill('  name3 ');
  await search.press('Enter');

  await expect(footer).toContainText('1–1 of 1');
  await expect(page.getByRole('row')).toHaveCount(2);
  expect(requests.at(-1)).toBe('offset=0&limit=10&search=name3');

  await search.clear();

  await expect(footer).toContainText('1–10 of 25');
});

test('a search with no match shows an empty state and keeps the field', async ({
  page,
}) => {
  await mockApi(page, (params) =>
    params.get('search') === 'zzz'
      ? { users: [], total: 0 }
      : pagesOf(3)(params),
  );
  await page.goto('/');
  const search = page.getByRole('searchbox', {
    name: 'Search users by name or email',
  });

  await search.fill('zzz');
  await search.press('Enter');

  await expect(
    page.getByRole('heading', { name: 'No users found' }),
  ).toBeVisible();
  await expect(search).toHaveValue('zzz');
});

test('a term the API would reject shows an error and sends no request', async ({
  page,
}) => {
  const requests = await mockApi(page, pagesOf(3));
  await page.goto('/');
  await expect(page.getByRole('row')).toHaveCount(4);
  const search = page.getByRole('searchbox', {
    name: 'Search users by name or email',
  });

  await search.fill('50%');
  await search.press('Enter');

  await expect(page.getByRole('alert')).toHaveText(
    'Search contains invalid characters',
  );
  expect(requests).toHaveLength(1);
});

test('both arrows are disabled when everything fits in one page', async ({
  page,
}) => {
  await mockApi(page, pagesOf(3));

  await page.goto('/');

  await expect(page.getByRole('row')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Next page' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await expect(
    page.getByRole('button', { name: 'Previous page' }),
  ).toHaveAttribute('aria-disabled', 'true');
});

test('the admin opens the detail of a user from the Actions column and updates it', async ({
  page,
}) => {
  const chiara = {
    id: 'u1',
    first_name: 'Chiara',
    last_name: 'Rossi',
    email: 'chiara.rossi@email.com',
    role: 'user',
    status: 'active',
  };
  await mockApi(page, () => ({ users: [chiara], total: 1 }));
  let sentChanges: unknown = null;
  await page.route(
    (url) => url.pathname === '/api/users/u1',
    (route) => {
      if (route.request().method() === 'PUT') {
        sentChanges = route.request().postDataJSON();
        // The PUT answers without the email.
        return route.fulfill({
          status: 200,
          json: {
            user: {
              id: 'u1',
              first_name: 'Anna',
              last_name: 'Rossi',
              role: 'user',
              status: 'blocked',
            },
          },
        });
      }
      return route.fulfill({ status: 200, json: { user: chiara } });
    },
  );

  await page.goto('/');
  await page
    .getByRole('button', { name: 'Open details of Chiara Rossi' })
    .click();

  const drawer = page.getByRole('dialog', { name: 'Chiara Rossi' });
  await expect(drawer).toContainText('chiara.rossi@email.com');
  // A user (not an admin) can be deleted: the button is there and enabled.
  await expect(drawer.getByRole('button', { name: 'Delete' })).toBeEnabled();

  await drawer.getByRole('button', { name: 'Update' }).click();
  const form = page.getByRole('dialog', { name: 'Update User' });
  await form.getByLabel('First name*').fill('Anna');
  await form.getByLabel('Status*').selectOption('blocked');
  await form.getByRole('button', { name: 'Update' }).click();

  await expect(page.getByRole('dialog', { name: 'Anna Rossi' })).toContainText(
    'Blocked',
  );
  expect(sentChanges).toEqual({
    first_name: 'Anna',
    last_name: 'Rossi',
    status: 'blocked',
  });
});
