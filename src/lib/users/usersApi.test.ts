import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnauthorizedError } from '@/lib/api/apiFetch';
import { createUser, listUsers, type UserInput } from './usersApi';

const user = {
  id: 'u1',
  first_name: 'Chiara',
  last_name: 'Rossi',
  email: 'chiara.rossi@email.com',
  role: 'user',
  status: 'active',
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const mockFetch = (...responses: Array<Response | Error>) => {
  const fetchMock = vi.fn();
  for (const response of responses) {
    fetchMock.mockImplementationOnce(() =>
      response instanceof Error
        ? Promise.reject(response)
        : Promise.resolve(response),
    );
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('listUsers', () => {
  it('asks for the page with offset and limit', async () => {
    const fetchMock = mockFetch(jsonResponse({ users: [], total: 0 }));

    await listUsers({ offset: 20, limit: 10 });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users?offset=20&limit=10',
      undefined,
    );
  });

  it('returns the users and the total', async () => {
    mockFetch(jsonResponse({ users: [user], total: 5 }));

    expect(await listUsers({ offset: 0, limit: 10 })).toEqual({
      ok: true,
      users: [user],
      total: 5,
    });
  });

  it('fails when the body is not a page', async () => {
    mockFetch(jsonResponse({ users: 'nope', total: 1 }));

    expect(await listUsers({ offset: 0, limit: 10 })).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('fails when a user has an unknown role or status', async () => {
    mockFetch(
      jsonResponse({ users: [{ ...user, status: 'pending' }], total: 1 }),
    );

    expect(await listUsers({ offset: 0, limit: 10 })).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('fails when the body is not JSON', async () => {
    mockFetch(new Response('<html></html>', { status: 200 }));

    expect(await listUsers({ offset: 0, limit: 10 })).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('reports the rate limit on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));

    expect(await listUsers({ offset: 0, limit: 10 })).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });

  it('fails on a server error', async () => {
    mockFetch(new Response(null, { status: 500 }));

    expect(await listUsers({ offset: 0, limit: 10 })).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('fails on a network error', async () => {
    mockFetch(new TypeError('network'));

    expect(await listUsers({ offset: 0, limit: 10 })).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('throws UnauthorizedError on 403, so the session ends', async () => {
    mockFetch(new Response(null, { status: 403 }));

    await expect(listUsers({ offset: 0, limit: 10 })).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });
});

describe('createUser', () => {
  const input: UserInput = {
    first_name: 'Anna',
    last_name: 'Rossi',
    email: 'anna@example.com',
    role: 'user',
    status: 'active',
  };

  it('posts the user as JSON', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ user, recoveryEmailSent: true }, 201),
    );

    await createUser(input);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('/api/users');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Content-Type')).toBe(
      'application/json',
    );
    expect(JSON.parse(String(init.body))).toEqual(input);
  });

  it('says whether the recovery email was sent', async () => {
    mockFetch(jsonResponse({ user, recoveryEmailSent: true }, 201));
    expect(await createUser(input)).toEqual({
      ok: true,
      recoveryEmailSent: true,
    });

    mockFetch(jsonResponse({ user, recoveryEmailSent: false }, 201));
    expect(await createUser(input)).toEqual({
      ok: true,
      recoveryEmailSent: false,
    });
  });

  it('still succeeds when the body of a 201 cannot be read', async () => {
    mockFetch(new Response('<html></html>', { status: 201 }));

    expect(await createUser(input)).toEqual({
      ok: true,
      recoveryEmailSent: false,
    });
  });

  it('reports an email that already has an account on 409', async () => {
    mockFetch(jsonResponse({ message: 'Email already registered' }, 409));

    expect(await createUser(input)).toEqual({
      ok: false,
      reason: 'duplicate-email',
    });
  });

  it('reports the rate limit on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));

    expect(await createUser(input)).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });

  it('fails on 400, on a server error and on a network error', async () => {
    mockFetch(
      jsonResponse({ message: 'Invalid email' }, 400),
      new Response(null, { status: 500 }),
      new TypeError('network'),
    );

    for (let attempt = 0; attempt < 3; attempt++) {
      expect(await createUser(input)).toEqual({
        ok: false,
        reason: 'failed',
      });
    }
  });

  it('throws UnauthorizedError on 403, so the session ends', async () => {
    mockFetch(new Response(null, { status: 403 }));

    await expect(createUser(input)).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
