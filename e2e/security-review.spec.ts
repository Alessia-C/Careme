import { randomUUID } from 'node:crypto';
import { test, expect, request } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { CAPTCHA_FAILED_MESSAGE } from '../shared/captcha';
import { BYPASS_STATE_PATH } from './global-setup';

// Security review of a deployment (issue #95). `test` comes from
// @playwright/test, not from ./test: the review needs the real backend, while
// ./test aborts every /api/* request.
// The scenarios use the real accounts of the test users, through the same
// endpoints as the app (JWT of the caller, never the service role).
const USER_A_EMAIL = process.env.SECURITY_USER_A_EMAIL ?? '';
const USER_A_PASSWORD = process.env.SECURITY_USER_A_PASSWORD ?? '';
const USER_B_EMAIL = process.env.SECURITY_USER_B_EMAIL ?? '';
const USER_B_PASSWORD = process.env.SECURITY_USER_B_PASSWORD ?? '';

// The review writes to a real project and tries cross-account writes: it must
// never run by mistake against production or in CI. Only a local server is
// accepted. To use a preview, add its host here after deciding it is safe.
const ALLOWED_HOSTNAMES = ['localhost', '127.0.0.1'];

function isAllowedTarget(baseUrl: string): boolean {
  try {
    return ALLOWED_HOSTNAMES.includes(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}

test.skip(
  !!process.env.CI ||
    !isAllowedTarget(process.env.E2E_BASE_URL ?? '') ||
    !process.env.SECURITY_REVIEW ||
    !USER_A_EMAIL ||
    !USER_A_PASSWORD ||
    !USER_B_EMAIL ||
    !USER_B_PASSWORD,
  'Needs E2E_BASE_URL on localhost, SECURITY_REVIEW=1 and the ' +
    'SECURITY_USER_A_* and SECURITY_USER_B_* credentials, and never runs in CI: ' +
    'it writes to a real project',
);
// The login sends the email and the password of the test users: a trace would
// record them. It is off in playwright.config.ts for a deployment, but
// `--trace on` on the command line would override that: test.use wins.
test.use({ trace: 'off' });
// One browser is enough: the requests do not depend on it.
test.skip(
  ({ browserName }) => browserName !== 'chromium',
  'The review runs on Chromium only',
);

// Recognizable name, so a leftover of an interrupted run can be found and
// removed by hand from the shared project.
const PRODUCT_NAME = 'security-review-issue-95';
const PRODUCT_BRAND = 'security-review';

const OWNED_PRODUCT = {
  name: PRODUCT_NAME,
  brand: PRODUCT_BRAND,
  category: 'skincare',
  status: 'new',
  note: null,
};

const FOREIGN_UPDATE = {
  name: 'changed-by-the-other-user',
  brand: 'changed-by-the-other-user',
  category: 'makeup',
  status: 'finished',
  note: 'changed-by-the-other-user',
};

// A request context that has the Vercel bypass cookie and, after the login, the
// session cookies of one user: the cookies of the two users never mix.
async function loginAs(
  baseURL: string,
  email: string,
  password: string,
): Promise<APIRequestContext> {
  const context = await request.newContext({
    baseURL,
    storageState: BYPASS_STATE_PATH,
  });
  // The server of the review uses the Turnstile test secret, which accepts any
  // token that is not empty.
  const response = await context.post('/api/auth/login', {
    data: { email, password, captchaToken: 'security-review-token' },
  });
  if (!response.ok()) {
    await context.dispose();
    throw new Error(`Login of a test user failed with ${response.status()}`);
  }
  return context;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// Reads body.product, the shape of every successful answer of the products API.
async function readProduct(
  response: Awaited<ReturnType<APIRequestContext['get']>>,
): Promise<Record<string, unknown>> {
  const body: unknown = await response.json();
  if (!isObject(body) || !isObject(body.product)) {
    throw new Error('The answer has no product');
  }
  return body.product;
}

test.describe('@security products of another user', () => {
  // Serial: the scenarios share the product of the user B, and the order
  // matters (the delete comes last).
  test.describe.configure({ mode: 'serial' });

  let userA: APIRequestContext;
  let userB: APIRequestContext;
  let productId = '';

  test.beforeAll(async ({ baseURL }) => {
    const url = baseURL ?? '';
    userA = await loginAs(url, USER_A_EMAIL, USER_A_PASSWORD);
    userB = await loginAs(url, USER_B_EMAIL, USER_B_PASSWORD);

    const created = await userB.post('/api/products', { data: OWNED_PRODUCT });
    expect(created.status()).toBe(201);
    const product = await readProduct(created);
    if (typeof product.id !== 'string') {
      throw new Error('The created product has no id');
    }
    productId = product.id;
  });

  test.afterAll(async () => {
    // The owner removes its own product. 404 is fine: it means it is already
    // gone, which is the case when the delete scenario failed on the other user.
    if (productId) {
      await userB.delete(`/api/products/${productId}`);
    }
    await userA.dispose();
    await userB.dispose();
  });

  test('GET of the product of another user is a 404', async () => {
    const response = await userA.get(`/api/products/${productId}`);

    expect(response.status()).toBe(404);
    expect(await response.json()).toEqual({ message: 'Product not found' });
  });

  test('PUT on the product of another user is a 404 and changes nothing', async () => {
    const response = await userA.put(`/api/products/${productId}`, {
      data: FOREIGN_UPDATE,
    });
    expect(response.status()).toBe(404);

    // The owner still sees the original values: the write never happened.
    const owned = await userB.get(`/api/products/${productId}`);
    expect(owned.status()).toBe(200);
    expect(await readProduct(owned)).toMatchObject(OWNED_PRODUCT);
  });

  test('DELETE of the product of another user is a 404 and removes nothing', async () => {
    const response = await userA.delete(`/api/products/${productId}`);
    expect(response.status()).toBe(404);

    // The product is still there for its owner.
    const owned = await userB.get(`/api/products/${productId}`);
    expect(owned.status()).toBe(200);
  });
});

// The id of the logged-in user, from the same endpoint the app uses at start.
async function readOwnId(context: APIRequestContext): Promise<string> {
  const response = await context.get('/api/auth/me');
  expect(response.status()).toBe(200);
  const body: unknown = await response.json();
  if (!isObject(body) || !isObject(body.user)) {
    throw new Error('The answer has no user');
  }
  if (typeof body.user.id !== 'string') {
    throw new Error('The user has no id');
  }
  return body.user.id;
}

async function readAccount(
  context: APIRequestContext,
): Promise<Record<string, unknown>> {
  const response = await context.get('/api/account');
  expect(response.status()).toBe(200);
  const body: unknown = await response.json();
  if (!isObject(body) || !isObject(body.account)) {
    throw new Error('The answer has no account');
  }
  return body.account;
}

test.describe('@security profile of another user', () => {
  // Serial: the scenarios share the two logins, and they only read or try to
  // write the profile of the user B, never create anything.
  test.describe.configure({ mode: 'serial' });

  const ADMIN_REQUIRED = { message: 'Admin access required' };

  let userA: APIRequestContext;
  let userB: APIRequestContext;
  let userBId = '';

  test.beforeAll(async ({ baseURL }) => {
    const url = baseURL ?? '';
    userA = await loginAs(url, USER_A_EMAIL, USER_A_PASSWORD);
    userB = await loginAs(url, USER_B_EMAIL, USER_B_PASSWORD);
    userBId = await readOwnId(userB);
  });

  test.afterAll(async () => {
    await userA.dispose();
    await userB.dispose();
  });

  test('GET of the profile of another user is a 403', async () => {
    const response = await userA.get(`/api/users/${userBId}`);

    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual(ADMIN_REQUIRED);
  });

  test('PUT on the profile of another user is a 403 and changes nothing', async () => {
    const before = await readAccount(userB);

    // The body has no status, so it is not valid for the endpoint: without
    // the role check the answer would be a 400 and nothing would be written.
    // The status is left out on purpose: it would block the user B if the
    // check were ever missing.
    const response = await userA.put(`/api/users/${userBId}`, {
      data: {
        first_name: FOREIGN_UPDATE.name,
        last_name: FOREIGN_UPDATE.brand,
      },
    });
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual(ADMIN_REQUIRED);

    // The profile is the same, and the user B can still use the session.
    expect(await readAccount(userB)).toEqual(before);
  });
});

test.describe('@security admin endpoints as a user', () => {
  // These requests must be refused before anything is read or written. They are
  // built so that a missing check can do no harm and is still visible:
  // - POST sends an empty body: without the role check the answer would be a
  //   400 and no account would be created.
  // - PUT and DELETE target a random uuid that does not exist, never the id of
  //   a real account: without the role check the answer would be a 404.
  test.describe.configure({ mode: 'serial' });

  const ADMIN_REQUIRED = { message: 'Admin access required' };

  let user: APIRequestContext;
  let missingUserId = '';

  test.beforeAll(async ({ baseURL }) => {
    user = await loginAs(baseURL ?? '', USER_A_EMAIL, USER_A_PASSWORD);
    missingUserId = randomUUID();
  });

  test.afterAll(async () => {
    await user.dispose();
  });

  test('GET /api/users is a 403', async () => {
    const response = await user.get('/api/users');

    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual(ADMIN_REQUIRED);
  });

  test('POST /api/users is a 403', async () => {
    const response = await user.post('/api/users', { data: {} });

    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual(ADMIN_REQUIRED);
  });

  test('PUT /api/users/:id is a 403', async () => {
    const response = await user.put(`/api/users/${missingUserId}`, {
      data: {},
    });

    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual(ADMIN_REQUIRED);
  });

  test('DELETE /api/users/:id is a 403', async () => {
    const response = await user.delete(`/api/users/${missingUserId}`);

    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual(ADMIN_REQUIRED);
  });
});

// A JWT built here: the header and the claims are readable, the signature is
// not valid. The sub is a random uuid, so no real account can ever match it.
function forgeAccessToken(claims: {
  expiresInSeconds: number;
  method: string;
}): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    sub: randomUUID(),
    role: 'authenticated',
    exp: now + claims.expiresInSeconds,
    amr: [{ method: claims.method, timestamp: now }],
  });
  return `${header}.${payload}.forged-signature`;
}

test.describe('@security password reset with a bad token', () => {
  const INVALID_LINK = { message: 'Invalid or expired link' };
  // Valid for the password policy, so that the refusal comes from the token.
  const NEW_PASSWORD = 'NewValid123!';
  const REFRESH_TOKEN = 'forged-refresh-token';

  let anonymous: APIRequestContext;

  test.beforeAll(async ({ baseURL }) => {
    // No login: the endpoint is public and these requests must fail without
    // any session. The bypass cookie is the only state.
    anonymous = await request.newContext({
      baseURL: baseURL ?? '',
      storageState: BYPASS_STATE_PATH,
    });
  });

  test.afterAll(async () => {
    await anonymous.dispose();
  });

  async function resetWith(accessToken: string, refreshToken = REFRESH_TOKEN) {
    return anonymous.post('/api/auth/reset', {
      data: { accessToken, refreshToken, password: NEW_PASSWORD },
    });
  }

  test('a token that is not a JWT is a 400', async () => {
    const response = await resetWith('not-a-token');

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual(INVALID_LINK);
  });

  test('an expired recovery token is a 400', async () => {
    const expired = forgeAccessToken({
      expiresInSeconds: -3600,
      method: 'recovery',
    });
    const response = await resetWith(expired);

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual(INVALID_LINK);
  });

  test('a recovery token with a forged signature is a 400', async () => {
    // Not expired and recent, so it passes the local checks: only the
    // verification done by Supabase can refuse it.
    const forged = forgeAccessToken({
      expiresInSeconds: 3600,
      method: 'recovery',
    });
    const response = await resetWith(forged);

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual(INVALID_LINK);
  });

  test('a token of a normal login is a 400', async () => {
    // A session that did not come from an emailed link must never be enough to
    // change a password.
    const login = forgeAccessToken({
      expiresInSeconds: 3600,
      method: 'password',
    });
    const response = await resetWith(login);

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual(INVALID_LINK);
  });
});

test.describe('@security captcha on the public auth endpoints', () => {
  // Valid for each endpoint, so that the refusal comes from the token. The
  // captcha is checked before Supabase is called: nothing is written.
  const bodies = {
    '/api/auth/login': { email: 'nobody@example.com', password: 'Valid123!' },
    '/api/auth/signup': {
      email: 'nobody@example.com',
      password: 'Valid123!',
      firstName: 'No',
      lastName: 'Body',
    },
    '/api/auth/recover': { email: 'nobody@example.com' },
  };

  let anonymous: APIRequestContext;

  test.beforeAll(async ({ baseURL }) => {
    anonymous = await request.newContext({
      baseURL: baseURL ?? '',
      storageState: BYPASS_STATE_PATH,
    });
  });

  test.afterAll(async () => {
    await anonymous.dispose();
  });

  for (const [path, data] of Object.entries(bodies)) {
    test(`${path} without a token is a generic 400`, async () => {
      const response = await anonymous.post(path, { data });

      expect(response.status()).toBe(400);
      expect(await response.json()).toEqual({
        message: CAPTCHA_FAILED_MESSAGE,
      });
    });
  }
});
