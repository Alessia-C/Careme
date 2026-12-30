import type { Locator, Page } from '@playwright/test';
import { test, expect } from './test';
import { mockAdminSession, mockNoSession, mockSession } from './helpers';

// Keyboard-only checks of issue #92: every drawer and modal opens, closes and
// confirms with Tab, Enter and Esc, and the Tab order follows the screen.
// The mouse is never used. Elements are focused with focus() and not with a
// click, because WebKit does not focus a button on a click.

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

// The name a screen reader would give the focused element: its aria-label, the
// element aria-labelledby points at, its label, or its text.
async function focusedName(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement)) return '';
    const labelledBy = element.getAttribute('aria-labelledby');
    const label =
      element.getAttribute('aria-label') ??
      (labelledBy ? document.getElementById(labelledBy)?.textContent : null) ??
      (element instanceof HTMLInputElement ||
      element instanceof HTMLSelectElement ||
      element instanceof HTMLTextAreaElement
        ? element.labels?.[0]?.textContent
        : null) ??
      element.textContent;
    return (label ?? '').replace(/\s+/g, ' ').trim();
  });
}

// The names of the elements reached by pressing Tab `count` times.
async function tabSequence(page: Page, count: number) {
  const names: string[] = [];
  for (let step = 0; step < count; step++) {
    await page.keyboard.press('Tab');
    names.push(await focusedName(page));
  }
  return names;
}

// Focus goes to the element and Enter activates it, as a keyboard user does
// after reaching it with Tab.
async function activateWithKeyboard(target: Locator) {
  await target.focus();
  await target.press('Enter');
}

test.describe('tab order', () => {
  // Safari, and so WebKit, does not move the focus to links and buttons with
  // Tab unless the user turns it on: only form controls would be reached.
  test.skip(
    ({ browserName }) => browserName === 'webkit',
    'WebKit does not Tab to links and buttons by default',
  );

  test('login follows the screen from top to bottom', async ({ page }) => {
    await mockNoSession(page);
    await page.goto('/login');
    await expect(page.getByLabel('Email*')).toBeVisible();

    expect(await tabSequence(page, 5)).toEqual([
      'Email*',
      'Password*',
      'Show password',
      'Forgot password?',
      'Sign in',
    ]);
  });

  test('signup follows the screen from top to bottom', async ({ page }) => {
    await mockNoSession(page);
    await page.goto('/signup');
    await expect(page.getByLabel('First Name*')).toBeVisible();

    expect(await tabSequence(page, 11)).toEqual([
      'First Name*',
      'Last Name*',
      'Email*',
      'Password*',
      'Show password',
      'Confirm Password*',
      'Show confirm password',
      'I confirm that I have read the Privacy Policy.*',
      'Privacy Policy',
      'Create account',
      'Log in',
    ]);
  });
});

test.describe('drawers and modals', () => {
  test('the product details open and close, and the focus comes back', async ({
    page,
  }) => {
    await mockProducts(page);
    await page.goto('/');
    const opener = page.getByRole('button', { name: 'Detail Eye Palette' });

    await activateWithKeyboard(opener);
    const drawer = page.getByRole('dialog', { name: 'Eye Palette' });
    await expect(drawer).toContainText('Warm Neutrals');

    // The page behind is not reachable: the focus is in the drawer or, after
    // its last element, leaves the page (body), but never lands on the list.
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press('Tab');
      const isBehind = await drawer.evaluate((node) => {
        const active = document.activeElement;
        return (
          active !== null && active !== document.body && !node.contains(active)
        );
      });
      expect(isBehind).toBe(false);
    }

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('the update drawer asks before losing changes, and Discard works with Enter', async ({
    page,
    browserName,
  }) => {
    await mockProducts(page);
    await page.goto('/');
    await activateWithKeyboard(
      page.getByRole('button', { name: 'Detail Eye Palette' }),
    );
    await activateWithKeyboard(
      page
        .getByRole('dialog', { name: 'Eye Palette' })
        .getByRole('button', { name: 'Update' }),
    );
    const form = page.getByRole('dialog', { name: 'Update Product' });
    await expect(form).toBeVisible();

    await form.getByLabel('Name*').focus();
    await page.keyboard.type(' Mini');
    await page.keyboard.press('Escape');

    // The safe answer has the focus, and Esc on the question keeps editing.
    const question = page.getByRole('alertdialog', { name: 'Unsaved changes' });
    await expect(question).toBeVisible();
    await expect(
      question.getByRole('button', { name: 'Continue editing' }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(question).toBeHidden();
    await expect(form).toBeVisible();
    await expect(form.getByLabel('Name*')).toHaveValue('Eye Palette Mini');

    await page.keyboard.press('Escape');
    await expect(question).toBeVisible();
    // Discard comes before Continue editing in the order of the screen. WebKit
    // does not Tab to buttons, so there it is focused directly.
    if (browserName === 'webkit') {
      await question.getByRole('button', { name: 'Discard' }).focus();
    } else {
      await page.keyboard.press('Shift+Tab');
    }
    await expect(
      question.getByRole('button', { name: 'Discard' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');

    // After Esc, Discard leaves the whole flow, like in product-update.spec.
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Detail Eye Palette' }),
    ).toBeFocused();
  });

  test('the profile opens from the badge and Esc gives the focus back', async ({
    page,
  }) => {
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
    const badge = page.getByRole('button', {
      name: /Your profile \(Jane Doe\)/,
    });

    await activateWithKeyboard(badge);
    const drawer = page.getByRole('dialog', { name: 'Your Profile' });
    await expect(drawer.getByText('jane@example.com')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(badge).toBeFocused();
  });

  test('the user details open from the list and Esc gives the focus back', async ({
    page,
  }) => {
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
    await page.goto('/');
    const opener = page.getByRole('button', {
      name: 'Open details of Chiara Rossi',
    });

    await activateWithKeyboard(opener);
    const drawer = page.getByRole('dialog', { name: 'Chiara Rossi' });
    await expect(drawer).toContainText('chiara.rossi@email.com');

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();
  });
});
