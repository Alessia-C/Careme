import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnauthorizedError } from '@/lib/api/apiFetch';
import {
  ACCOUNT_QUERY_KEY,
  cacheUpdatedAccount,
  changePassword,
  deleteAccount,
  getAccount,
  updateAccount,
  type Account,
  type PasswordInput,
} from './accountApi';
import {
  ACCOUNT_BLOCKED_MESSAGE,
  SAME_PASSWORD_MESSAGE,
} from '@shared/validation';

const account: Account = {
  firstName: 'John',
  lastName: 'Doe',
  email: 'john@example.com',
};

const accountBody = {
  account: { first_name: 'John', last_name: 'Doe', email: 'john@example.com' },
};

const passwordInput: PasswordInput = {
  currentPassword: 'OldPass1!',
  newPassword: 'NewPass1!',
  confirmPassword: 'NewPass1!',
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

describe('getAccount', () => {
  it('returns the account with camelCase names', async () => {
    const fetchMock = mockFetch(jsonResponse(accountBody));

    expect(await getAccount()).toEqual({ ok: true, account });
    expect(fetchMock).toHaveBeenCalledWith('/api/account', undefined);
  });

  it('reports the rate limit on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));
    expect(await getAccount()).toEqual({ ok: false, reason: 'rate-limited' });
  });

  it('fails on a 500', async () => {
    mockFetch(new Response(null, { status: 500 }));
    expect(await getAccount()).toEqual({ ok: false, reason: 'failed' });
  });

  it('fails on a network error', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await getAccount()).toEqual({ ok: false, reason: 'failed' });
  });

  it.each([
    ['not JSON', new Response('<html></html>', { status: 200 })],
    ['without the account', jsonResponse({})],
    [
      'with a missing field',
      jsonResponse({ account: { first_name: 'John', last_name: 'Doe' } }),
    ],
  ])('fails on a body %s', async (_name, response) => {
    mockFetch(response);
    expect(await getAccount()).toEqual({ ok: false, reason: 'failed' });
  });

  it('lets a 401 propagate', async () => {
    mockFetch(new Response(null, { status: 401 }));
    await expect(getAccount()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('treats a 403 (blocked user) as an ended session', async () => {
    mockFetch(new Response(null, { status: 403 }));
    await expect(getAccount()).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

describe('updateAccount', () => {
  it('puts only the two names, as snake_case JSON', async () => {
    const fetchMock = mockFetch(jsonResponse(accountBody));

    await updateAccount({ firstName: 'John', lastName: 'Doe' });

    expect(fetchMock).toHaveBeenCalledWith('/api/account', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ first_name: 'John', last_name: 'Doe' }),
    });
  });

  it('returns the saved account', async () => {
    mockFetch(jsonResponse(accountBody));
    expect(await updateAccount({ firstName: 'John', lastName: 'Doe' })).toEqual(
      { ok: true, account },
    );
  });

  it('reports the rate limit on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));
    expect(await updateAccount({ firstName: 'J', lastName: 'D' })).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });

  it.each([400, 404, 500])('fails on a %i', async (status) => {
    mockFetch(new Response(null, { status }));
    expect(await updateAccount({ firstName: 'J', lastName: 'D' })).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('fails on a body that is not an account', async () => {
    mockFetch(jsonResponse({ account: null }));
    expect(await updateAccount({ firstName: 'J', lastName: 'D' })).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('fails on a network error', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await updateAccount({ firstName: 'J', lastName: 'D' })).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('lets a 401 propagate', async () => {
    mockFetch(new Response(null, { status: 401 }));
    await expect(
      updateAccount({ firstName: 'J', lastName: 'D' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('treats a 403 (blocked user) as an ended session', async () => {
    mockFetch(new Response(null, { status: 403 }));
    await expect(
      updateAccount({ firstName: 'J', lastName: 'D' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

describe('cacheUpdatedAccount', () => {
  it('writes the account and cancels a request still on its way', () => {
    const queryClient = new QueryClient();
    const cancelQueries = vi.spyOn(queryClient, 'cancelQueries');

    cacheUpdatedAccount(queryClient, account);

    expect(cancelQueries).toHaveBeenCalledWith({
      queryKey: ACCOUNT_QUERY_KEY,
    });
    expect(queryClient.getQueryData(ACCOUNT_QUERY_KEY)).toEqual(account);
  });
});

describe('changePassword', () => {
  it('posts the three passwords untouched, as snake_case JSON', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ message: 'Password updated', expires_at: 1900000000 }),
    );

    await changePassword({
      currentPassword: ' Old Pass1! ',
      newPassword: ' New Pass1! ',
      confirmPassword: ' New Pass1! ',
    });

    expect(fetchMock).toHaveBeenCalledWith('/api/account/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        current_password: ' Old Pass1! ',
        new_password: ' New Pass1! ',
        confirm_password: ' New Pass1! ',
      }),
    });
  });

  it('returns the new expiry on 200', async () => {
    mockFetch(
      jsonResponse({ message: 'Password updated', expires_at: 1900000000 }),
    );
    expect(await changePassword(passwordInput)).toEqual({
      ok: true,
      expiresAt: 1900000000,
    });
  });

  it('fails on a 200 without the expiry', async () => {
    mockFetch(jsonResponse({ message: 'Password updated' }));
    expect(await changePassword(passwordInput)).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('tells a wrong current password apart', async () => {
    mockFetch(jsonResponse({ message: 'Current password is incorrect' }, 400));
    expect(await changePassword(passwordInput)).toEqual({
      ok: false,
      reason: 'wrong-password',
    });
  });

  it('tells a new password equal to the current one apart', async () => {
    mockFetch(jsonResponse({ message: SAME_PASSWORD_MESSAGE }, 400));
    expect(await changePassword(passwordInput)).toEqual({
      ok: false,
      reason: 'same-password',
    });
  });

  it.each([
    ['another message', jsonResponse({ message: 'Password too weak' }, 400)],
    ['no JSON', new Response('oops', { status: 400 })],
  ])('reports any other 400 as invalid (%s)', async (_name, response) => {
    mockFetch(response);
    expect(await changePassword(passwordInput)).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('reports the rate limit on 429', async () => {
    mockFetch(new Response(null, { status: 429 }));
    expect(await changePassword(passwordInput)).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });

  it('fails on a 500', async () => {
    mockFetch(new Response(null, { status: 500 }));
    expect(await changePassword(passwordInput)).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('fails on a network error', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await changePassword(passwordInput)).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('lets a 401 propagate', async () => {
    mockFetch(new Response(null, { status: 401 }));
    await expect(changePassword(passwordInput)).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it('treats a 403 (blocked user) as an ended session', async () => {
    mockFetch(new Response(null, { status: 403 }));
    await expect(changePassword(passwordInput)).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });
});

describe('deleteAccount', () => {
  const noContent = () => new Response(null, { status: 204 });

  it('sends a DELETE with no body and succeeds on a 204', async () => {
    const fetchMock = mockFetch(noContent());

    expect(await deleteAccount()).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/account', {
      method: 'DELETE',
    });
  });

  // An HTML fallback answers 200: it must not pass for a deleted account.
  it('fails on any other success status', async () => {
    mockFetch(new Response('<!doctype html>', { status: 200 }));
    expect(await deleteAccount()).toEqual({ ok: false, reason: 'failed' });
  });

  it.each([
    [429, 'rate-limited'],
    [500, 'failed'],
  ])('fails on a %i', async (status, reason) => {
    mockFetch(new Response(null, { status }));
    expect(await deleteAccount()).toEqual({ ok: false, reason });
  });

  it('fails on a network error', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await deleteAccount()).toEqual({ ok: false, reason: 'failed' });
  });

  it('lets a 401 propagate', async () => {
    mockFetch(new Response(null, { status: 401 }));
    await expect(deleteAccount()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('treats a 403 for a blocked account as an ended session', async () => {
    mockFetch(jsonResponse({ message: ACCOUNT_BLOCKED_MESSAGE }, 403));
    await expect(deleteAccount()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  // The other 403s refuse the deletion, not the session.
  it.each([
    jsonResponse({ message: 'Admins cannot delete their own account' }, 403),
    jsonResponse({ message: 'Account cannot be deleted' }, 403),
    new Response(null, { status: 403 }),
  ])('fails on any other 403', async (response) => {
    mockFetch(response);
    expect(await deleteAccount()).toEqual({ ok: false, reason: 'failed' });
  });
});
