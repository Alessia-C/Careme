import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

// Automated WCAG 2 A and AA scan (issue #92). Only critical and serious
// violations fail the test: the manual checks are listed in
// docs/features/accessibility-audit.md.
export async function expectNoSeriousViolations(page: Page) {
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

// The app asks GET /api/auth/me on every page load to restore the session.
// Without a mock the request would hit the static preview server, not the API.
export async function mockNoSession(page: Page) {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 401,
      json: { message: 'Missing or invalid authorization header' },
    }),
  );
}

// The home page asks GET /api/products as soon as it opens. For a spec that is
// not about the list, an empty one keeps the page out of its loading state
// (its role="status" would clash with the status messages the spec checks).
export async function mockEmptyProducts(page: Page) {
  await page.route(
    (url) => url.pathname === '/api/products',
    (route) => route.fulfill({ status: 200, json: { products: [], total: 0 } }),
  );
}

// Body of GET /api/auth/me for a logged-in user. The names feed the header
// badge: without them the app treats the session as invalid.
export const loggedInSession = {
  user: {
    id: 'user-1',
    email: 'jane@example.com',
    first_name: 'Jane',
    last_name: 'Doe',
    role: 'user',
  },
  // Far in the future, so the renewal timer never fires during the test.
  expires_at: 4102444800,
};

export async function mockSession(page: Page) {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, json: loggedInSession }),
  );
}

// Same session, with the admin role: the home page then shows the users list.
export async function mockAdminSession(page: Page) {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...loggedInSession,
        user: { ...loggedInSession.user, role: 'admin' },
      },
    }),
  );
}
