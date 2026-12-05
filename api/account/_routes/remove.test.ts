import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError, AuthSessionMissingError } from '@supabase/supabase-js';
import {
  buildClearedRefreshCookie,
  buildClearedSessionCookie,
  getSessionCookieName,
} from '../../_lib/auth.js';
import {
  makeReq,
  makeRes,
  stubSignedInSupabase,
  stubSupabaseEnv,
  withErrorHandler,
  expectNoSessionCookie,
} from '../../_lib/test-helpers.js';
import route from './remove.js';

// vi.mock is hoisted above the imports, so the fakes must be created with
// vi.hoisted to already exist when the mock factory runs.
const { getUser, rpc, single, from, createClient } = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  single: vi.fn(),
  from: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock('@supabase/supabase-js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@supabase/supabase-js')>()),
  createClient,
}));

const validHeaders = { authorization: 'Bearer valid-token' };
const handler = withErrorHandler(route);

async function callHandler(
  method = 'DELETE',
  headers: Record<string, string> = validHeaders,
  cookies: Record<string, string> = {},
) {
  const { res, asExpress } = makeRes();
  await handler(makeReq(method, undefined, headers, cookies), asExpress);
  return res;
}

// withAuth calls is_active and the handler calls delete_own_account through the
// same rpc: the fake answers each one separately.
function stubRpc(deletion: { data: unknown; error: unknown }) {
  rpc.mockImplementation(async (name: string) =>
    name === 'delete_own_account' ? deletion : { data: true, error: null },
  );
}

function expectNothingDeleted() {
  expect(rpc).not.toHaveBeenCalledWith('delete_own_account');
}

beforeEach(() => {
  stubSupabaseEnv();
  stubSignedInSupabase({ getUser, rpc, single, from, createClient });
  stubRpc({ data: true, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('DELETE /api/account', () => {
  it('should answer 204 when the account is deleted', async () => {
    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(204);
    expect(res.end).toHaveBeenCalled();
  });

  it('should clear both session cookies after the deletion', async () => {
    const res = await callHandler();

    expect(res.setHeader).toHaveBeenCalledWith('Set-Cookie', [
      buildClearedSessionCookie(),
      buildClearedRefreshCookie(),
    ]);
  });

  it('should forbid caching the response', async () => {
    const res = await callHandler();

    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });

  it('should delete as the caller, without passing any id', async () => {
    await callHandler();

    expect(createClient).toHaveBeenLastCalledWith(
      expect.any(String),
      'anon-key',
      expect.objectContaining({
        global: { headers: { Authorization: 'Bearer valid-token' } },
      }),
    );
    expect(rpc).toHaveBeenLastCalledWith('delete_own_account');
  });

  it('should use the token of the session cookie', async () => {
    const res = await callHandler(
      'DELETE',
      {},
      { [getSessionCookieName()]: 'cookie-token' },
    );

    expect(res.status).toHaveBeenCalledWith(204);
    expect(createClient).toHaveBeenLastCalledWith(
      expect.any(String),
      'anon-key',
      expect.objectContaining({
        global: { headers: { Authorization: 'Bearer cookie-token' } },
      }),
    );
  });

  it('should ignore an account id sent with the request', async () => {
    const { res, asExpress } = makeRes();
    const req = Object.assign(
      makeReq('DELETE', { id: 'user-2' }, validHeaders),
      { params: { id: 'user-2' }, query: { id: 'user-2' } },
    );

    await handler(req, asExpress);

    expect(res.status).toHaveBeenCalledWith(204);
    expect(rpc).toHaveBeenLastCalledWith('delete_own_account');
    expect(JSON.stringify(rpc.mock.calls)).not.toContain('user-2');
  });

  it('should refuse an admin without deleting anything', async () => {
    single.mockResolvedValue({
      data: { role: 'admin', first_name: 'Jane', last_name: 'Doe' },
      error: null,
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Admins cannot delete their own account',
    });
    expectNothingDeleted();
    expectNoSessionCookie(res);
  });

  it('should return 403 when the account is blocked', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'Account blocked' });
    expectNothingDeleted();
    expectNoSessionCookie(res);
  });

  it('should return 401 when there is no token', async () => {
    const res = await callHandler('DELETE', {});

    expect(res.status).toHaveBeenCalledWith(401);
    expectNothingDeleted();
  });

  it('should return 401 when the session was revoked', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(401);
    expectNothingDeleted();
  });

  it.each([false, null, 'true'])(
    'should return 403 and keep the session when the database answers %j',
    async (data) => {
      stubRpc({ data, error: null });

      const res = await callHandler();

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Account cannot be deleted',
      });
      expectNoSessionCookie(res);
    },
  );

  it('should return 429 and keep the session when rate limited', async () => {
    stubRpc({
      data: null,
      error: new AuthApiError('slow down', 429, 'over_request_rate_limit'),
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(429);
    expectNoSessionCookie(res);
  });

  it('should return 500 and keep the session when the deletion fails', async () => {
    stubRpc({ data: null, error: new Error('db.internal:5432 down') });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('db.internal');
    expectNoSessionCookie(res);
  });

  it('should return 405 for a method other than DELETE', async () => {
    const res = await callHandler('POST');

    expect(res.status).toHaveBeenCalledWith(405);
    expect(getUser).not.toHaveBeenCalled();
  });
});
