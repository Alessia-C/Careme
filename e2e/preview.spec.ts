import { test, expect } from './test';
import { isOwnCspViolation } from './csp-violations';
import { mockNoSession } from './helpers';

// What vercel.json adds: the local preview server has neither the rewrites nor
// the headers, so these run only against a deployment.
test.skip(!process.env.E2E_BASE_URL, 'Needs a Vercel deployment');

for (const path of ['/login', '/signup', '/forgot-password']) {
  test(`${path} is served by the app when opened directly`, async ({
    request,
  }) => {
    const response = await request.get(path);

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/html');
  });
}

test('/reset-password is served without leaking a referrer', async ({
  request,
}) => {
  const response = await request.get('/reset-password');

  expect(response.status()).toBe(200);
  expect(response.headers()['referrer-policy']).toBe('no-referrer');
});

// Same header the Vitest test reads from vercel.json, here as the deployment
// really sends it. Report-only until the console shows no violation.
const CSP_HEADER = 'content-security-policy-report-only';

for (const path of ['/login', '/api/health']) {
  test(`${path} carries the security headers`, async ({ request }) => {
    const headers = (await request.get(path)).headers();

    expect(headers['strict-transport-security']).toContain('max-age=');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['permissions-policy']).toContain('camera=()');
    expect(headers[CSP_HEADER]).toContain("frame-ancestors 'none'");
  });
}

test('the login page loads with no CSP violation in the console', async ({
  page,
}) => {
  await mockNoSession(page);
  const violations: string[] = [];
  page.on('console', (message) => {
    const source = message.location().url;
    if (isOwnCspViolation(message.text(), source)) {
      // The source tells a message of the app from one of an injected script.
      violations.push(`${message.text()} [source: ${source}]`);
    }
  });

  await page.goto('/login');
  await expect(page.getByRole('heading').first()).toBeVisible();

  expect(violations).toEqual([]);
});
