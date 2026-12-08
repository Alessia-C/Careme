import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError } from '@supabase/supabase-js';
import {
  makeReq,
  makeRes,
  stubSignedInSupabase,
  stubSupabaseEnv,
  withErrorHandler,
} from '../../_lib/test-helpers.js';
import route from './detail.js';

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
const targetId = '123e4567-e89b-42d3-a456-426614174000';
const targetUser = {
  id: targetId,
  first_name: 'Anna',
  last_name: 'Bianchi',
  email: 'anna@example.com',
  role: 'user',
  status: 'active',
};

const handler = withErrorHandler(route);

async function callHandler(
  id: string = targetId,
  headers: Record<string, string> = validHeaders,
) {
  const { res, asExpress } = makeRes();
  const req = Object.assign(makeReq('GET', undefined, headers), {
    params: { id },
  });
  await handler(req, asExpress);
  return res;
}

// withAuth calls is_active and the handler calls get_user through the same rpc:
// the fake answers each one separately.
function stubRpc(detail: { data: unknown; error: unknown }) {
  rpc.mockImplementation(async (name: string) =>
    name === 'get_user' ? detail : { data: true, error: null },
  );
}

function stubRole(role: string) {
  single.mockResolvedValue({
    data: { role, first_name: 'Jane', last_name: 'Doe' },
    error: null,
  });
}

function expectNothingRead() {
  expect(rpc).not.toHaveBeenCalledWith('get_user', expect.anything());
}

beforeEach(() => {
  stubSupabaseEnv();
  stubSignedInSupabase({ getUser, rpc, single, from, createClient });
  stubRole('admin');
  stubRpc({ data: { user: targetUser }, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('GET /api/users/:id', () => {
  it.each([
    ['an active user', targetUser],
    ['a blocked user', { ...targetUser, status: 'blocked' }],
    ['another admin', { ...targetUser, role: 'admin' }],
  ])('should return the details of %s', async (_kind, user) => {
    stubRpc({ data: { user }, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ user });
  });

  it('should read the user with one database call, as the caller', async () => {
    await callHandler();

    const detailCalls = rpc.mock.calls.filter(([name]) => name === 'get_user');
    expect(detailCalls).toEqual([['get_user', { p_user_id: targetId }]]);
    expect(createClient).toHaveBeenLastCalledWith(
      'https://example.supabase.co',
      'anon-key',
      expect.objectContaining({
        global: { headers: { Authorization: 'Bearer valid-token' } },
      }),
    );
  });

  it('should forbid caching the response', async () => {
    const res = await callHandler();

    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });

  it('should return 401 when there is no token', async () => {
    const res = await callHandler(targetId, {});

    expect(res.status).toHaveBeenCalledWith(401);
    expectNothingRead();
  });

  it('should return 401 when the session is not valid', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthApiError('invalid JWT', 401, 'bad_jwt'),
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(401);
    expectNothingRead();
  });

  it('should return 403 when the account is blocked', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
    expectNothingRead();
  });

  // The malformed id shows that the role is checked before the id.
  it.each([targetId, 'not-a-uuid'])(
    'should return 403 to a user who is not an admin (id %s)',
    async (id) => {
      stubRole('user');

      const res = await callHandler(id);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Admin access required',
      });
      expectNothingRead();
    },
  );

  it('should return 404 when the id is malformed', async () => {
    const res = await callHandler('not-a-uuid');

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'User not found' });
    expectNothingRead();
  });

  it('should return 404 when no user has the id', async () => {
    stubRpc({ data: { user: null }, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'User not found' });
  });

  it('should return 403 when the database refuses the caller', async () => {
    stubRpc({ data: null, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'Admin access required' });
  });

  it('should return 429 when Supabase rate limits the request', async () => {
    stubRpc({
      data: null,
      error: new AuthApiError('rate limit', 429, 'over_request_rate_limit'),
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(429);
  });

  it('should return 500 when the query fails', async () => {
    stubRpc({ data: null, error: new Error('database down') });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(500);
  });

  it.each([
    ['not an object', true],
    ['without the user', {}],
    ['with a user that is not an object', { user: 'anna' }],
  ])('should return 500 when the result is %s', async (_reason, data) => {
    stubRpc({ data, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(500);
  });
});
