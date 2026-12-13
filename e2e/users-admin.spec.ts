import type { Page } from '@playwright/test';
import { test, expect } from './test';
import { loggedInSession } from './helpers';

type FakeUser = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  status: string;
};

const chiara: FakeUser = {
  id: 'u1',
  first_name: 'Chiara',
  last_name: 'Rossi',
  email: 'chiara.rossi@email.com',
  role: 'user',
  status: 'active',
};

// Fake API with a logged-in admin and an in-memory list of users, so that what
// the admin does shows up when the list is asked again. No real data is
// touched. `writes` collects every request that changes something.
async function mockApi(page: Page, initialUsers: FakeUser[]) {
  let users = initialUsers;
  const writes: { method: string; path: string; body: unknown }[] = [];
  const recordWrite = (method: string, path: string, body: unknown) =>
    writes.push({ method, path, body });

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
      const request = route.request();
      if (request.method() !== 'POST') {
        return route.fulfill({
          status: 200,
          json: { users, total: users.length },
        });
      }
      // postDataJSON() is `any`: the body is what the app's form sends.
      const input: Omit<FakeUser, 'id'> = request.postDataJSON();
      recordWrite('POST', '/api/users', input);
      users = [...users, { id: 'u2', ...input }];
      return route.fulfill({ status: 201, json: { recoveryEmailSent: true } });
    },
  );
  await page.route(
    (url) => url.pathname.startsWith('/api/users/'),
    (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      const user = users.find(({ id }) => pathname === `/api/users/${id}`);
      if (!user) {
        return route.fulfill({ status: 404, json: {} });
      }
      if (request.method() === 'DELETE') {
        recordWrite('DELETE', pathname, null);
        users = users.filter(({ id }) => id !== user.id);
        return route.fulfill({ status: 204 });
      }
      if (request.method() === 'PUT') {
        const changes: Partial<FakeUser> = request.postDataJSON();
        recordWrite('PUT', pathname, changes);
        const updated = { ...user, ...changes };
        users = users.map((item) => (item.id === user.id ? updated : item));
        return route.fulfill({ status: 200, json: { user: updated } });
      }
      return route.fulfill({ status: 200, json: { user } });
    },
  );

  return writes;
}

const openDetails = async (page: Page) => {
  await page
    .getByRole('button', { name: 'Open details of Chiara Rossi' })
    .click();
  return page.getByRole('dialog', { name: 'Chiara Rossi' });
};

test('the admin creates a user, who gets the email to set the password', async ({
  page,
}) => {
  const writes = await mockApi(page, [chiara]);
  await page.goto('/');

  await page.getByRole('button', { name: 'Add user' }).click();
  const form = page.getByRole('dialog', { name: 'Create User' });
  await form.getByLabel('First name*').fill('Marco');
  await form.getByLabel('Last name*').fill('Bianchi');
  await form.getByLabel('Email*').fill('marco.bianchi@email.com');
  await form.getByRole('button', { name: 'Create User' }).click();

  await expect(form).toBeHidden();
  await expect(
    page.getByText('An email to set the password was sent.'),
  ).toBeVisible();
  await expect(page.getByRole('row', { name: /Marco Bianchi/ })).toBeVisible();
  expect(writes).toEqual([
    {
      method: 'POST',
      path: '/api/users',
      body: {
        first_name: 'Marco',
        last_name: 'Bianchi',
        email: 'marco.bianchi@email.com',
        role: 'user',
        status: 'active',
      },
    },
  ]);
});

test('the admin deletes a user after confirming', async ({ page }) => {
  const writes = await mockApi(page, [chiara]);
  await page.goto('/');
  const drawer = await openDetails(page);

  await drawer.getByRole('button', { name: 'Delete' }).click();
  await page
    .getByRole('alertdialog', { name: 'Delete user' })
    .getByRole('button', { name: 'Delete' })
    .click();

  await expect(drawer).toBeHidden();
  await expect(page.getByText('User deleted successfully')).toBeVisible();
  await expect(page.getByRole('row', { name: /Chiara Rossi/ })).toHaveCount(0);
  expect(writes).toEqual([
    { method: 'DELETE', path: '/api/users/u1', body: null },
  ]);
});

test('the admin unblocks a blocked user', async ({ page }) => {
  const writes = await mockApi(page, [{ ...chiara, status: 'blocked' }]);
  await page.goto('/');
  const drawer = await openDetails(page);

  await drawer.getByRole('button', { name: 'Update' }).click();
  const form = page.getByRole('dialog', { name: 'Update User' });
  await form.getByLabel('Status*').selectOption('active');
  await form.getByRole('button', { name: 'Update' }).click();

  await expect(drawer).toContainText('Active');
  await expect(page.getByRole('row', { name: /Chiara Rossi/ })).toContainText(
    'Active',
  );
  expect(writes).toEqual([
    {
      method: 'PUT',
      path: '/api/users/u1',
      body: { first_name: 'Chiara', last_name: 'Rossi', status: 'active' },
    },
  ]);
});
