import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnauthorizedError } from '@/lib/api/apiFetch';
import { QueryClient } from '@tanstack/react-query';
import {
  cacheUpdatedUser,
  createUser,
  deleteUser,
  getUser,
  listUsers,
  updateUser,
  userDetailKey,
  USERS_LIST_QUERY_KEY,
  type UserChanges,
  type UserInput,
} from './usersApi';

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

  it('sends the search, encoded, when there is one', async () => {
    const fetchMock = mockFetch(jsonResponse({ users: [], total: 0 }));

    await listUsers({ offset: 0, limit: 10, search: 'anna+1@email.com' });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users?offset=0&limit=10&search=anna%2B1%40email.com',
      undefined,
    );
  });

  it('sends no search when it is empty', async () => {
    const fetchMock = mockFetch(jsonResponse({ users: [], total: 0 }));

    await listUsers({ offset: 0, limit: 10, search: '' });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users?offset=0&limit=10',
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

describe('getUser', () => {
  it('asks for the user by id', async () => {
    const fetchMock = mockFetch(jsonResponse({ user }));

    await getUser('u 1');

    expect(fetchMock).toHaveBeenCalledWith('/api/users/u%201', undefined);
  });

  it('returns the user', async () => {
    mockFetch(jsonResponse({ user }));

    expect(await getUser('u1')).toEqual({ ok: true, user });
  });

  it('reports a user that does not exist on 404', async () => {
    mockFetch(new Response(null, { status: 404 }));

    expect(await getUser('u1')).toEqual({ ok: false, reason: 'not-found' });
  });

  it('reports the rate limit on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));

    expect(await getUser('u1')).toEqual({ ok: false, reason: 'rate-limited' });
  });

  it('fails on a server error, a network error and a body that is not a user', async () => {
    mockFetch(
      new Response(null, { status: 500 }),
      new TypeError('network'),
      jsonResponse({ user: { id: 'u1' } }),
      new Response('<html></html>', { status: 200 }),
    );

    for (let attempt = 0; attempt < 4; attempt++) {
      expect(await getUser('u1')).toEqual({ ok: false, reason: 'failed' });
    }
  });

  it('throws UnauthorizedError on 403, so the session ends', async () => {
    mockFetch(new Response(null, { status: 403 }));

    await expect(getUser('u1')).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

describe('updateUser', () => {
  const changes: UserChanges = {
    first_name: 'Anna',
    last_name: 'Rossi',
    status: 'blocked',
  };
  // What the PUT answers with: the user without the email.
  const updated = {
    id: 'u1',
    first_name: 'Chiara',
    last_name: 'Rossi',
    role: 'user',
    status: 'active',
  };

  it('sends the changes with PUT', async () => {
    const fetchMock = mockFetch(jsonResponse({ user: updated }));

    await updateUser('u1', changes);

    expect(fetchMock).toHaveBeenCalledWith('/api/users/u1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    });
  });

  it('returns the updated user', async () => {
    mockFetch(jsonResponse({ user: updated }));

    expect(await updateUser('u1', changes)).toEqual({
      ok: true,
      user: updated,
    });
  });

  it('reports a user that does not exist on 404', async () => {
    mockFetch(new Response(null, { status: 404 }));

    expect(await updateUser('u1', changes)).toEqual({
      ok: false,
      reason: 'not-found',
    });
  });

  it('reports the admin blocking their own account, without ending the session', async () => {
    mockFetch(
      jsonResponse({ message: 'You cannot block your own account' }, 403),
    );

    expect(await updateUser('u1', changes)).toEqual({
      ok: false,
      reason: 'own-account',
    });
  });

  it('throws UnauthorizedError on any other 403, so the session ends', async () => {
    mockFetch(
      jsonResponse({ message: 'Admin access required' }, 403),
      new Response(null, { status: 403 }),
    );

    await expect(updateUser('u1', changes)).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    await expect(updateUser('u1', changes)).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it('reports the rate limit on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));

    expect(await updateUser('u1', changes)).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });

  it('fails on 400, on a server error, on a network error and on a body that is not a user', async () => {
    mockFetch(
      jsonResponse({ message: 'Invalid' }, 400),
      new Response(null, { status: 500 }),
      new TypeError('network'),
      jsonResponse({ user: { id: 'u1' } }),
    );

    for (let attempt = 0; attempt < 4; attempt++) {
      expect(await updateUser('u1', changes)).toEqual({
        ok: false,
        reason: 'failed',
      });
    }
  });
});

describe('cacheUpdatedUser', () => {
  const updated = {
    id: 'u1',
    first_name: 'Anna',
    last_name: 'Rossi',
    role: 'user',
    status: 'blocked',
  } as const;

  it('writes the detail with the email it had, and asks the list again', () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    cacheUpdatedUser(queryClient, updated, 'chiara.rossi@email.com');

    expect(queryClient.getQueryData(userDetailKey('u1'))).toEqual({
      ...updated,
      email: 'chiara.rossi@email.com',
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: USERS_LIST_QUERY_KEY });
  });
});

describe('deleteUser', () => {
  it('sends DELETE and succeeds on 204', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 204 }));

    expect(await deleteUser('u1')).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/users/u1', {
      method: 'DELETE',
    });
  });

  it('is a success on 404: the account is already gone', async () => {
    mockFetch(new Response(null, { status: 404 }));

    expect(await deleteUser('u1')).toEqual({ ok: true });
  });

  it.each([
    'Admin accounts cannot be deleted',
    'You cannot delete your own account',
  ])(
    'reports not-allowed on the 403 "%s", without ending the session',
    async (message) => {
      mockFetch(jsonResponse({ message }, 403));

      expect(await deleteUser('u1')).toEqual({
        ok: false,
        reason: 'not-allowed',
      });
    },
  );

  it('throws UnauthorizedError on any other 403, so the session ends', async () => {
    mockFetch(
      jsonResponse({ message: 'Admin access required' }, 403),
      jsonResponse({ message: 'User cannot be deleted' }, 403),
      new Response(null, { status: 403 }),
    );

    await expect(deleteUser('u1')).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(deleteUser('u1')).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(deleteUser('u1')).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('reports the rate limit on 429 and a failure on 500', async () => {
    mockFetch(
      new Response(null, { status: 429 }),
      new Response(null, { status: 500 }),
    );

    expect(await deleteUser('u1')).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
    expect(await deleteUser('u1')).toEqual({ ok: false, reason: 'failed' });
  });
});
