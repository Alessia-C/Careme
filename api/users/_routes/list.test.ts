import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError } from '@supabase/supabase-js';
import {
  makeReq,
  makeRes,
  stubRole,
  stubSignedInSupabase,
  stubSupabaseEnv,
  withErrorHandler,
} from '../../_lib/test-helpers.js';
import route from './list.js';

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
const listedUsers = [
  {
    id: 'user-2',
    first_name: 'Anna',
    last_name: 'Bianchi',
    email: 'anna@example.com',
    role: 'user',
    status: 'blocked',
  },
  {
    id: 'user-1',
    first_name: '',
    last_name: '',
    email: 'admin@example.com',
    role: 'admin',
    status: 'active',
  },
];
const listResult = { users: listedUsers, total: 2 };

const handler = withErrorHandler(route);

async function callHandler(
  query: Record<string, unknown> = {},
  headers: Record<string, string> = validHeaders,
) {
  const { res, asExpress } = makeRes();
  const req = Object.assign(makeReq('GET', undefined, headers), { query });
  await handler(req, asExpress);
  return res;
}

// withAuth calls is_active and the handler calls list_users through the same
// rpc: the fake answers each one separately.
function stubRpc(listing: { data: unknown; error: unknown }) {
  rpc.mockImplementation(async (name: string) =>
    name === 'list_users' ? listing : { data: true, error: null },
  );
}

function expectNothingListed() {
  expect(rpc).not.toHaveBeenCalledWith('list_users', expect.anything());
}

beforeEach(() => {
  stubSupabaseEnv();
  stubSignedInSupabase({ getUser, rpc, single, from, createClient });
  stubRole(single, 'admin');
  stubRpc({ data: listResult, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('GET /api/users', () => {
  it('should return every user, blocked ones included, and the total', async () => {
    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(listResult);
  });

  it('should ask for the first 10 users by default', async () => {
    await callHandler();

    expect(rpc).toHaveBeenCalledWith('list_users', {
      p_limit: 10,
      p_offset: 0,
      p_search: null,
    });
  });

  it('should pass limit and offset to the database', async () => {
    await callHandler({ limit: '20', offset: '40' });

    expect(rpc).toHaveBeenCalledWith('list_users', {
      p_limit: 20,
      p_offset: 40,
      p_search: null,
    });
  });

  it('should pass the trimmed search to the database', async () => {
    await callHandler({ search: '  anna@example.com ' });

    expect(rpc).toHaveBeenCalledWith('list_users', {
      p_limit: 10,
      p_offset: 0,
      p_search: 'anna@example.com',
    });
  });

  it('should treat a blank search as no search', async () => {
    await callHandler({ search: '   ' });

    expect(rpc).toHaveBeenCalledWith('list_users', {
      p_limit: 10,
      p_offset: 0,
      p_search: null,
    });
  });

  it('should accept a search of 100 characters', async () => {
    const res = await callHandler({ search: 'a'.repeat(100) });

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('should return 400 when the search is too long', async () => {
    const res = await callHandler({ search: 'a'.repeat(101) });

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Search is too long (max 100 characters)',
    });
    expectNothingListed();
  });

  it.each([
    '50%',
    'a_b',
    'a\\b',
    'a*b',
    'a"b',
    'a,b',
    'a(b',
    'a)b',
    'a\u0000b',
  ])(
    'should return 400 when the search has a forbidden character: %j',
    async (search) => {
      const res = await callHandler({ search });

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Search contains invalid characters',
      });
      expectNothingListed();
    },
  );

  it.each([
    ['repeated', ['anna', 'rossi']],
    ['an object', { a: 'b' }],
  ])('should return 400 when the search is %s', async (_reason, search) => {
    const res = await callHandler({ search });

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Search must be a string',
    });
    expectNothingListed();
  });

  it('should check the role before the search', async () => {
    stubRole(single, 'user');

    const res = await callHandler({ search: '50%' });

    expect(res.status).toHaveBeenCalledWith(403);
    expectNothingListed();
  });

  it('should keep the total on a page after the last one', async () => {
    stubRpc({ data: { users: [], total: 3 }, error: null });

    const res = await callHandler({ offset: '10' });

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ users: [], total: 3 });
  });

  it('should forbid caching the response', async () => {
    const res = await callHandler();

    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });

  it('should return 401 when there is no token', async () => {
    const res = await callHandler({}, {});

    expect(res.status).toHaveBeenCalledWith(401);
    expectNothingListed();
  });

  it('should return 403 when the account is blocked', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
    expectNothingListed();
  });

  // The invalid limit shows that the role is checked before the parameters.
  it('should return 403 to a user who is not an admin', async () => {
    stubRole(single, 'user');

    const res = await callHandler({ limit: 'abc' });

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'Admin access required' });
    expectNothingListed();
  });

  it('should return 403 when the database refuses the caller', async () => {
    stubRpc({ data: null, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'Admin access required' });
  });

  it.each([
    ['zero', '0'],
    ['above the maximum', '21'],
    ['negative', '-1'],
    ['a decimal', '1.5'],
    ['text', 'abc'],
    ['empty', ''],
    ['repeated', ['5', '6']],
  ])('should return 400 when the limit is %s', async (_reason, limit) => {
    const res = await callHandler({ limit });

    expect(res.status).toHaveBeenCalledWith(400);
    expectNothingListed();
  });

  it.each([
    ['negative', '-1'],
    ['a decimal', '1.5'],
    ['text', 'abc'],
    ['too long', '1234567890'],
  ])('should return 400 when the offset is %s', async (_reason, offset) => {
    const res = await callHandler({ offset });

    expect(res.status).toHaveBeenCalledWith(400);
    expectNothingListed();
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
    ['without the users', { total: 1 }],
    ['without the total', { users: [] }],
  ])('should return 500 when the result is %s', async (_reason, data) => {
    stubRpc({ data, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(500);
  });
});
