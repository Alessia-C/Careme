import type { Page, Route } from '@playwright/test';
import { test, expect } from './test';
import { mockEmptyProducts, mockSession } from './helpers';

const OLD_PASSWORD = 'OldPass1!';
const NEW_PASSWORD = 'NewPass1!';
const SAME_PASSWORD_MESSAGE =
  'The new password must be different from the current one';

// Fake API with a logged-in user (Jane Doe, jane@example.com). The account is
// kept in memory, so a save shows in the next read. The password endpoint
// accepts only OLD_PASSWORD as the current password. It records what the page
// sent so a test can check it, and how many times the account was asked.
// `deletionStatuses` are the answers to the DELETE, one per attempt.
async function mockApi(
  page: Page,
  { accountStatus = 200, deletionStatuses = [204] } = {},
) {
  const account = { first_name: 'Jane', last_name: 'Doe' };
  const accountUpdates: unknown[] = [];
  const passwordChanges: unknown[] = [];
  const requests = {
    accountReads: 0,
    accountDeletions: 0,
    accountUpdates,
    passwordChanges,
  };
  const accountBody = () => ({
    account: { ...account, email: 'jane@example.com' },
  });

  await mockSession(page);
  await mockEmptyProducts(page);
  await page.route(
    (url) => url.pathname === '/api/account',
    (route) => {
      if (route.request().method() === 'DELETE') {
        const status = deletionStatuses[requests.accountDeletions] ?? 204;
        requests.accountDeletions += 1;
        return route.fulfill({ status });
      }
      if (route.request().method() === 'PUT') {
        const body = route.request().postDataJSON();
        requests.accountUpdates.push(body);
        account.first_name = body.first_name;
        account.last_name = body.last_name;
        return route.fulfill({ status: 200, json: accountBody() });
      }
      requests.accountReads += 1;
      return accountStatus === 200
        ? route.fulfill({ status: 200, json: accountBody() })
        : route.fulfill({ status: accountStatus, json: { message: 'Failed' } });
    },
  );
  await page.route(
    (url) => url.pathname === '/api/account/password',
    (route) => {
      const body = route.request().postDataJSON();
      requests.passwordChanges.push(body);
      return body.current_password === OLD_PASSWORD
        ? route.fulfill({
            status: 200,
            json: { message: 'Password updated', expires_at: 4102444800 },
          })
        : route.fulfill({
            status: 400,
            json: { message: 'Current password is incorrect' },
          });
    },
  );

  return requests;
}

const badge = (page: Page, name = 'Jane Doe') =>
  page.getByRole('button', { name: `Your profile (${name})` });

const profile = (page: Page) =>
  page.getByRole('dialog', { name: 'Your Profile' });

// A confirmation is said by the live region of the drawer and shown in a box
// that is hidden from assistive technology: both are checked.
async function expectConfirmation(page: Page, message: string) {
  await expect(profile(page).getByRole('status')).toHaveText(message);
  await expect(
    profile(page).locator('[aria-hidden="true"]').getByText(message),
  ).toBeVisible();
}

// `withKeyboard` is for the tests that check where the focus goes back: Safari
// does not focus a button on click, so the dialog would have no button to give
// the focus back to.
async function openProfile(page: Page, { withKeyboard = false } = {}) {
  await page.goto('/');
  if (withKeyboard) {
    await badge(page).press('Enter');
  } else {
    await badge(page).click();
  }
  await expect(profile(page)).toBeVisible();
  await expect(profile(page).getByText('jane@example.com')).toBeVisible();
}

async function fillPasswords(
  page: Page,
  {
    current = OLD_PASSWORD,
    next = NEW_PASSWORD,
    confirm,
  }: { current?: string; next?: string; confirm?: string } = {},
) {
  await profile(page).getByLabel('Current Password*').fill(current);
  await profile(page).getByLabel('New Password*').fill(next);
  await profile(page)
    .getByLabel('Confirm Password*')
    .fill(confirm ?? next);
}

test('the profile is asked only when it is opened, and shows the account', async ({
  page,
}) => {
  const requests = await mockApi(page);
  await page.goto('/');
  await expect(badge(page)).toBeVisible();
  expect(requests.accountReads).toBe(0);

  await badge(page).click();

  const drawer = profile(page);
  await expect(drawer.getByText('jane@example.com')).toBeVisible();
  await expect(drawer.getByText('Jane', { exact: true })).toBeVisible();
  await expect(drawer.getByText('Doe', { exact: true })).toBeVisible();
  await expect(
    drawer.getByRole('img', { name: 'Not shown for security' }),
  ).toBeVisible();
  await expect(
    drawer.getByText(/This action is permanent and cannot be undone/),
  ).toBeVisible();
  await expect(
    drawer.getByRole('heading', { name: 'Danger zone' }),
  ).toBeAttached();
  expect(requests.accountReads).toBe(1);
});

test('the profile shows an error when it cannot be loaded', async ({
  page,
}) => {
  await mockApi(page, { accountStatus: 500 });
  await page.goto('/');

  await badge(page).click();

  await expect(page.getByText('Something went wrong')).toBeVisible();
  await expect(
    page.getByText(
      'We couldn’t load your profile data. Please try again later.',
    ),
  ).toBeVisible();
});

test('the names are saved and the badge shows the new initials', async ({
  page,
}) => {
  const requests = await mockApi(page);
  await openProfile(page);

  await profile(page).getByRole('button', { name: 'Update' }).click();
  await expect(profile(page).getByLabel('First Name*')).toBeFocused();
  await expect(profile(page).getByLabel('Email')).toBeDisabled();
  await profile(page).getByLabel('First Name*').fill('Janet');
  await profile(page).getByLabel('Last Name*').fill('Roe');
  await profile(page).getByRole('button', { name: 'Save Changes' }).click();

  await expectConfirmation(page, 'Profile updated successfully');
  expect(requests.accountUpdates).toEqual([
    { first_name: 'Janet', last_name: 'Roe' },
  ]);
  await expect(badge(page, 'Janet Roe')).toHaveText('JR');
  await expect(
    profile(page).getByRole('button', { name: 'Update' }),
  ).toBeFocused();
});

test('an empty name is refused before anything is sent', async ({ page }) => {
  const requests = await mockApi(page);
  await openProfile(page);
  await profile(page).getByRole('button', { name: 'Update' }).click();

  await profile(page).getByLabel('First Name*').fill('');
  await profile(page).getByLabel('First Name*').blur();

  await expect(
    profile(page)
      .getByText(/First name is required/)
      .first(),
  ).toBeVisible();
  await expect(
    profile(page).getByRole('button', { name: 'Save Changes' }),
  ).toBeDisabled();
  expect(requests.accountUpdates).toEqual([]);
});

test('while the names are edited, the password button says why it does nothing', async ({
  page,
}) => {
  await mockApi(page);
  await openProfile(page);

  await profile(page).getByRole('button', { name: 'Update' }).click();

  const change = profile(page).getByRole('button', {
    name: 'Change Password',
  });
  await expect(change).toHaveAttribute('aria-disabled', 'true');
  await expect(change).toHaveAccessibleDescription(
    'Save or cancel your profile changes to change your password.',
  );
  await expect(
    profile(page).getByRole('button', { name: 'Delete Account' }),
  ).toHaveAttribute('aria-disabled', 'true');
  // Forced on purpose: Playwright waits for an aria-disabled button to be
  // enabled, and the point is that a click on it opens nothing.
  await change.click({ force: true });
  await expect(profile(page).getByLabel('Current Password*')).toBeHidden();
});

test('closing with changes asks first, and Discard closes the profile', async ({
  page,
}) => {
  const requests = await mockApi(page);
  await openProfile(page, { withKeyboard: true });
  await profile(page).getByRole('button', { name: 'Update' }).click();
  await profile(page).getByLabel('First Name*').fill('Janet');

  await profile(page).getByRole('button', { name: 'Close' }).click();
  const question = page.getByRole('alertdialog', { name: 'Unsaved changes' });
  await expect(question).toBeVisible();

  await question.getByRole('button', { name: 'Continue editing' }).click();
  await expect(profile(page).getByLabel('First Name*')).toHaveValue('Janet');

  await page.keyboard.press('Escape');
  await question.getByRole('button', { name: 'Discard' }).click();

  await expect(profile(page)).toBeHidden();
  await expect(badge(page)).toBeFocused();
  expect(requests.accountUpdates).toEqual([]);
});

test('the password is changed and the user stays signed in', async ({
  page,
}) => {
  const requests = await mockApi(page);
  await openProfile(page);

  await profile(page).getByRole('button', { name: 'Change Password' }).click();
  await expect(profile(page).getByLabel('Current Password*')).toBeFocused();
  await fillPasswords(page);
  await profile(page).getByRole('button', { name: 'Save Changes' }).click();

  await expectConfirmation(page, 'Password updated successfully');
  expect(requests.passwordChanges).toEqual([
    {
      current_password: OLD_PASSWORD,
      new_password: NEW_PASSWORD,
      confirm_password: NEW_PASSWORD,
    },
  ]);
  await expect(profile(page).getByLabel('New Password*')).toBeHidden();
  await expect(badge(page)).toBeVisible();
  await expect(page).toHaveURL('/');
});

test('a wrong current password is shown on its field and the typing stays', async ({
  page,
}) => {
  await mockApi(page);
  await openProfile(page);
  await profile(page).getByRole('button', { name: 'Change Password' }).click();
  await fillPasswords(page, { current: 'Wrong1!pass' });

  await profile(page).getByRole('button', { name: 'Save Changes' }).click();

  await expect(
    profile(page).getByLabel('Current Password*'),
  ).toHaveAccessibleDescription('Current password is incorrect');
  await expect(profile(page).getByRole('status')).toHaveText(
    'Current password is incorrect',
  );
  await expect(profile(page).getByLabel('New Password*')).toHaveValue(
    NEW_PASSWORD,
  );
  await expect(page).toHaveURL('/');
});

test('a new password equal to the current one is refused on its field', async ({
  page,
}) => {
  const requests = await mockApi(page);
  await openProfile(page);
  await profile(page).getByRole('button', { name: 'Change Password' }).click();

  await fillPasswords(page, { current: OLD_PASSWORD, next: OLD_PASSWORD });
  await profile(page).getByLabel('Confirm Password*').blur();

  await expect(
    profile(page).getByLabel('New Password*'),
  ).toHaveAccessibleDescription(SAME_PASSWORD_MESSAGE);
  await expect(
    profile(page).getByRole('button', { name: 'Save Changes' }),
  ).toBeDisabled();
  expect(requests.passwordChanges).toEqual([]);
});

test('each password field has its own show/hide button', async ({ page }) => {
  await mockApi(page);
  await openProfile(page);
  await profile(page).getByRole('button', { name: 'Change Password' }).click();

  for (const name of [
    'Show current password',
    'Show new password',
    'Show confirm password',
  ]) {
    await expect(profile(page).getByRole('button', { name })).toBeVisible();
  }
  await profile(page)
    .getByRole('button', { name: 'Show current password' })
    .click();
  await expect(profile(page).getByLabel('Current Password*')).toHaveAttribute(
    'type',
    'text',
  );
});

const deletion = (page: Page) =>
  page.getByRole('alertdialog', { name: 'Delete account' });

// Opened from the keyboard, so the focus is on the button in every browser
// (WebKit does not focus a button on click) and its return can be checked.
async function askToDelete(page: Page) {
  await openProfile(page);
  await profile(page)
    .getByRole('button', { name: 'Delete Account' })
    .press('Enter');
  await expect(deletion(page)).toHaveAccessibleDescription(/cannot be undone/);
}

test('deleting the account goes to the login with a confirmation', async ({
  page,
}) => {
  const requests = await mockApi(page);
  await askToDelete(page);

  await deletion(page)
    .getByRole('button', { name: 'Delete my account' })
    .click();

  await expect(page).toHaveURL('/login');
  // Right after the URL changes the previous page can still be in the DOM with
  // its own live regions, so the status is picked by its message.
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Your account has been deleted' }),
  ).toBeVisible();
  expect(requests.accountDeletions).toBe(1);
});

test('cancelling the deletion changes nothing', async ({ page }) => {
  const requests = await mockApi(page);
  await askToDelete(page);

  await deletion(page).getByRole('button', { name: 'Cancel' }).click();

  await expect(deletion(page)).toBeHidden();
  await expect(profile(page)).toBeVisible();
  await expect(
    profile(page).getByRole('button', { name: 'Delete Account' }),
  ).toBeFocused();
  expect(requests.accountDeletions).toBe(0);
});

test('Escape does not close the confirmation while deleting', async ({
  page,
}) => {
  await mockApi(page);
  // Not answered while the test looks: the deletion stays in progress.
  const deletions: Route[] = [];
  await page.route(
    (url) => url.pathname === '/api/account',
    (route) => {
      if (route.request().method() !== 'DELETE') return route.fallback();
      deletions.push(route);
    },
  );
  await askToDelete(page);
  await deletion(page)
    .getByRole('button', { name: 'Delete my account' })
    .click();
  await expect.poll(() => deletions.length).toBe(1);

  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await expect(deletion(page)).toBeVisible();
  await expect(
    deletion(page).getByRole('button', { name: 'Deleting…' }),
  ).toBeVisible();
  // Left pending, closing the page would send it to the server.
  await deletions[0]?.abort();
});

test('a failed deletion can be tried again', async ({ page }) => {
  const requests = await mockApi(page, { deletionStatuses: [500, 204] });
  await askToDelete(page);
  await deletion(page)
    .getByRole('button', { name: 'Delete my account' })
    .click();

  await expect(deletion(page).getByRole('alert')).toContainText(
    'We couldn’t delete your account. Please try again.',
  );
  await expect(page).toHaveURL('/');
  await deletion(page).getByRole('button', { name: 'Try again' }).click();

  await expect(page).toHaveURL('/login');
  expect(requests.accountDeletions).toBe(2);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('the initials of the badge are readable, not clipped', async ({
    page,
  }) => {
    await mockApi(page);
    await page.goto('/');
    await expect(badge(page)).toBeVisible();

    // A clipped 1px element still counts as visible: measure it.
    const box = await badge(page).getByText('JD').boundingBox();

    // "JD" at 14px is about 17x20: well above the 1x1 of a clipped element.
    expect(box?.width ?? 0).toBeGreaterThan(10);
    expect(box?.height ?? 0).toBeGreaterThan(10);
  });

  test('the profile opens from the badge', async ({ page }) => {
    await mockApi(page);
    await openProfile(page);

    await expect(
      profile(page).getByRole('button', { name: 'Update' }),
    ).toBeVisible();
  });
});
