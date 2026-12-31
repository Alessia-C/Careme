import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useServiceStatusStore from '@/stores/serviceStatusStore';
import {
  fetchSession,
  login,
  logout,
  refreshSession,
  requestPasswordReset,
  resetPassword,
  signup,
} from './authApi';
import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
} from '@shared/captcha';
import {
  PASSWORD_POLICY_MESSAGE,
  SAME_PASSWORD_MESSAGE,
} from '@shared/validation';

const input = {
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@example.com',
  password: 'Str0ng!pass',
  captchaToken: 'captcha-token',
};

const mockFetch = (response: Response | Error) => {
  const fetchMock = vi.fn(() =>
    response instanceof Error
      ? Promise.reject(response)
      : Promise.resolve(response),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('signup', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts only the five signup fields as JSON', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 201 }));

    await signup(input);

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  });

  it('returns ok on 201', async () => {
    mockFetch(new Response(null, { status: 201 }));
    expect(await signup(input)).toEqual({ ok: true });
  });

  it('returns rate-limited on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));
    expect(await signup(input)).toEqual({ ok: false, reason: 'rate-limited' });
  });

  it.each([400, 500])('returns failed on %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(await signup(input)).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed when the network is down', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await signup(input)).toEqual({ ok: false, reason: 'failed' });
  });
});

describe('login', () => {
  const credentials = {
    email: 'jane@example.com',
    password: 'secret',
    captchaToken: 'captcha-token',
  };
  const loginBody = {
    message: 'Login successful',
    user: {
      id: 'user-1',
      email: 'jane@example.com',
      role: 'user',
      first_name: 'Jane',
      last_name: 'Doe',
    },
    expires_at: 1790000000,
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts only email, password and captcha token as JSON', async () => {
    const fetchMock = mockFetch(Response.json(loginBody));

    await login(credentials);

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
  });

  it('returns the user and role on 200', async () => {
    mockFetch(Response.json(loginBody));

    expect(await login(credentials)).toEqual({
      ok: true,
      user: {
        id: 'user-1',
        email: 'jane@example.com',
        firstName: 'Jane',
        lastName: 'Doe',
      },
      role: 'user',
      expiresAt: 1790000000,
    });
  });

  it.each([400, 403])(
    'returns the same invalid-credentials reason on %i',
    async (status) => {
      mockFetch(new Response(null, { status }));
      expect(await login(credentials)).toEqual({
        ok: false,
        reason: 'invalid-credentials',
      });
    },
  );

  it('returns rate-limited on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));
    expect(await login(credentials)).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });

  it('returns failed on 500', async () => {
    mockFetch(new Response(null, { status: 500 }));
    expect(await login(credentials)).toEqual({ ok: false, reason: 'failed' });
  });

  it.each([
    ['an unknown role', { user: { id: 'u', email: 'e', role: 'root' } }],
    ['a missing user', {}],
  ])('returns failed on 200 with %s', async (_label, body) => {
    mockFetch(Response.json(body));
    expect(await login(credentials)).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed when the body is not JSON', async () => {
    mockFetch(new Response('oops', { status: 200 }));
    expect(await login(credentials)).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed when the network is down', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await login(credentials)).toEqual({ ok: false, reason: 'failed' });
  });
});

describe('logout', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts an empty JSON object, without any token', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 200 }));

    await logout();

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
  });

  it.each([200, 401])('returns ok on %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(await logout()).toEqual({ ok: true });
  });

  it.each([429, 500])('returns failed on %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(await logout()).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed on a network error', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await logout()).toEqual({ ok: false, reason: 'failed' });
  });
});

describe('fetchSession', () => {
  it('reads the session with a plain GET, without any token', async () => {
    const fetchMock = mockFetch(Response.json({}));

    await fetchSession();

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me');
  });

  it('returns the user and role on 200', async () => {
    mockFetch(
      Response.json({
        user: {
          id: 'user-1',
          email: 'jane@example.com',
          role: 'admin',
          first_name: 'Ada',
          last_name: 'Lovelace',
        },
        expires_at: 1790000000,
      }),
    );

    expect(await fetchSession()).toEqual({
      ok: true,
      user: {
        id: 'user-1',
        email: 'jane@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
      },
      role: 'admin',
      expiresAt: 1790000000,
    });
  });

  it.each([401, 403])('returns no-session on %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(await fetchSession()).toEqual({ ok: false, reason: 'no-session' });
  });

  it.each([429, 500])('returns failed on %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(await fetchSession()).toEqual({ ok: false, reason: 'failed' });
  });

  it.each([
    ['an unknown role', { id: 'u', email: 'a@b.c', role: 'superuser' }],
    [
      'a missing email',
      { id: 'u', role: 'user', first_name: 'J', last_name: 'D' },
    ],
    [
      'a missing first name',
      { id: 'u', email: 'a@b.c', role: 'user', last_name: 'D' },
    ],
  ])('returns failed when the body has %s', async (_label, user) => {
    mockFetch(Response.json({ user, expires_at: 1790000000 }));
    expect(await fetchSession()).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed when the expiry is missing', async () => {
    mockFetch(
      Response.json({ user: { id: 'u', email: 'a@b.c', role: 'user' } }),
    );
    expect(await fetchSession()).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed when the body is not JSON', async () => {
    mockFetch(new Response('<html>', { status: 200 }));
    expect(await fetchSession()).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed on a network error', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await fetchSession()).toEqual({ ok: false, reason: 'failed' });
  });
});

describe('refreshSession', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts an empty JSON body, without any token', async () => {
    const fetchMock = mockFetch(Response.json({ expires_at: 1790000000 }));

    await refreshSession();

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
  });

  it('returns the new expiry on 200', async () => {
    mockFetch(Response.json({ expires_at: 1790003600 }));

    expect(await refreshSession()).toEqual({ ok: true, expiresAt: 1790003600 });
  });

  it.each([401, 403])('returns no-session on %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(await refreshSession()).toEqual({ ok: false, reason: 'no-session' });
  });

  it.each([429, 500])('returns failed on %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(await refreshSession()).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed when the expiry is missing', async () => {
    mockFetch(Response.json({}));
    expect(await refreshSession()).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed when the body is not JSON', async () => {
    mockFetch(new Response('<html>', { status: 200 }));
    expect(await refreshSession()).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed on a network error', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await refreshSession()).toEqual({ ok: false, reason: 'failed' });
  });
});

describe('requestPasswordReset', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts only the email and the captcha token as JSON', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 200 }));

    await requestPasswordReset({
      email: 'jane@example.com',
      captchaToken: 'captcha-token',
    });

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'jane@example.com',
        captchaToken: 'captcha-token',
      }),
    });
  });

  it('returns ok on 200, whether or not the email is registered', async () => {
    mockFetch(Response.json({ message: 'If the email is registered' }));
    expect(
      await requestPasswordReset({
        email: 'ghost@example.com',
        captchaToken: 'captcha-token',
      }),
    ).toEqual({
      ok: true,
    });
  });

  it('returns rate-limited on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));
    expect(
      await requestPasswordReset({
        email: 'jane@example.com',
        captchaToken: 'captcha-token',
      }),
    ).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });

  it.each([400, 500])('returns failed on %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(
      await requestPasswordReset({
        email: 'jane@example.com',
        captchaToken: 'captcha-token',
      }),
    ).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('returns failed when the network is down', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(
      await requestPasswordReset({
        email: 'jane@example.com',
        captchaToken: 'captcha-token',
      }),
    ).toEqual({
      ok: false,
      reason: 'failed',
    });
  });
});

describe('resetPassword', () => {
  const input = {
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    password: 'NewValid123!',
  };

  const badRequest = (message: string) =>
    Response.json({ message }, { status: 400 });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the two tokens and the new password as JSON', async () => {
    const fetchMock = mockFetch(Response.json({ message: 'Password updated' }));

    await resetPassword(input);

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  });

  it('returns ok on 200', async () => {
    mockFetch(Response.json({ message: 'Password updated' }));
    expect(await resetPassword(input)).toEqual({ ok: true });
  });

  it('returns invalid-link for a 400 about the link', async () => {
    mockFetch(badRequest('Invalid or expired link'));
    expect(await resetPassword(input)).toEqual({
      ok: false,
      reason: 'invalid-link',
    });
  });

  it('returns invalid-link when the 400 has no readable body', async () => {
    mockFetch(new Response('not json', { status: 400 }));
    expect(await resetPassword(input)).toEqual({
      ok: false,
      reason: 'invalid-link',
    });
  });

  it('returns same-password when the API says so', async () => {
    mockFetch(badRequest(SAME_PASSWORD_MESSAGE));
    expect(await resetPassword(input)).toEqual({
      ok: false,
      reason: 'same-password',
    });
  });

  it('returns weak-password when the API rejects the policy', async () => {
    mockFetch(badRequest(PASSWORD_POLICY_MESSAGE));
    expect(await resetPassword(input)).toEqual({
      ok: false,
      reason: 'weak-password',
    });
  });

  it('returns rate-limited on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));
    expect(await resetPassword(input)).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });

  it.each([403, 500])('returns failed on %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(await resetPassword(input)).toEqual({ ok: false, reason: 'failed' });
  });

  it('returns failed when the network is down', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await resetPassword(input)).toEqual({ ok: false, reason: 'failed' });
  });
});

// These functions never throw: the callers (mutateAsync in the session hooks)
// rely on always getting a result. A 502, 503 or 504 is reported through the
// service status store instead, and the result stays the "failed" one.
describe('service unavailable', () => {
  const calls = {
    signup: () => signup(input),
    login: () =>
      login({
        email: input.email,
        password: input.password,
        captchaToken: input.captchaToken,
      }),
    logout: () => logout(),
    fetchSession: () => fetchSession(),
    refreshSession: () => refreshSession(),
    requestPasswordReset: () =>
      requestPasswordReset({
        email: input.email,
        captchaToken: input.captchaToken,
      }),
    resetPassword: () =>
      resetPassword({
        accessToken: 'access',
        refreshToken: 'refresh',
        password: input.password,
      }),
  };

  beforeEach(() => useServiceStatusStore.setState({ isUnavailable: false }));

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe.each(Object.entries(calls))('%s', (_name, call) => {
    it.each([502, 503, 504])(
      'flags the service and returns failed on %i',
      async (status) => {
        mockFetch(new Response(null, { status }));

        expect(await call()).toEqual({ ok: false, reason: 'failed' });
        expect(useServiceStatusStore.getState().isUnavailable).toBe(true);
      },
    );

    it.each([400, 401, 403, 429, 500])(
      'does not flag the service on %i',
      async (status) => {
        mockFetch(new Response(null, { status }));

        await call();

        expect(useServiceStatusStore.getState().isUnavailable).toBe(false);
      },
    );

    it('does not flag the service when the network is down', async () => {
      mockFetch(new TypeError('Failed to fetch'));

      await call();

      expect(useServiceStatusStore.getState().isUnavailable).toBe(false);
    });
  });
});

describe('captcha failures', () => {
  const calls = {
    signup: () => signup(input),
    login: () =>
      login({
        email: input.email,
        password: input.password,
        captchaToken: input.captchaToken,
      }),
    requestPasswordReset: () =>
      requestPasswordReset({
        email: input.email,
        captchaToken: input.captchaToken,
      }),
  };

  beforeEach(() => useServiceStatusStore.setState({ isUnavailable: false }));

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe.each(Object.entries(calls))('%s', (_name, call) => {
    it('returns captcha-failed on the 400 of the captcha', async () => {
      mockFetch(
        Response.json({ message: CAPTCHA_FAILED_MESSAGE }, { status: 400 }),
      );

      expect(await call()).toEqual({ ok: false, reason: 'captcha-failed' });
    });

    // The page must not be replaced by the outage page when only the captcha
    // check is down: the user can try again.
    it('returns captcha-unavailable on the 503 of the captcha without flagging the service', async () => {
      mockFetch(
        Response.json(
          { message: CAPTCHA_UNAVAILABLE_MESSAGE },
          { status: 503 },
        ),
      );

      expect(await call()).toEqual({
        ok: false,
        reason: 'captcha-unavailable',
      });
      expect(useServiceStatusStore.getState().isUnavailable).toBe(false);
    });

    it('still flags the service on any other 503', async () => {
      mockFetch(
        Response.json(
          { message: 'Service under maintenance, please try again later' },
          { status: 503 },
        ),
      );

      expect(await call()).toEqual({ ok: false, reason: 'failed' });
      expect(useServiceStatusStore.getState().isUnavailable).toBe(true);
    });
  });

  it('keeps the invalid-credentials reason for a login 400 with another message', async () => {
    mockFetch(
      Response.json({ message: 'Invalid email or password' }, { status: 400 }),
    );

    expect(await calls.login()).toEqual({
      ok: false,
      reason: 'invalid-credentials',
    });
  });
});
