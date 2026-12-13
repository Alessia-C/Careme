import { test, expect } from './test';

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
