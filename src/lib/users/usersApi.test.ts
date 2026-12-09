import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnauthorizedError } from '@/lib/api/apiFetch';
import { listUsers } from './usersApi';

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
