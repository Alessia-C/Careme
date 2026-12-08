import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError } from '@supabase/supabase-js';
import {
  expectNoSessionCookie,
  makeReq,
  makeRes,
  stubSignedInSupabase,
  stubSupabaseEnv,
  withErrorHandler,
} from '../../_lib/test-helpers.js';
import route from './remove.js';

// vi.mock is hoisted above the imports, so the fakes must be created with
// vi.hoisted to already exist when the mock factory runs.
const { getUser, rpc, single, maybeSingle, from, createClient } = vi.hoisted(
  () => ({
    getUser: vi.fn(),
    rpc: vi.fn(),
    single: vi.fn(),
    maybeSingle: vi.fn(),
    from: vi.fn(),
    createClient: vi.fn(),
  }),
);

vi.mock('@supabase/supabase-js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@supabase/supabase-js')>()),
  createClient,
}));

const adminId = 'aaaaaaaa-e89b-42d3-a456-426614174000';
const targetId = '123e4567-e89b-42d3-a456-426614174000';
const validHeaders = { authorization: 'Bearer valid-token' };
const handler = withErrorHandler(route);

async function callHandler(
  id: string = targetId,
  headers: Record<string, string> = validHeaders,
) {
  const { res, asExpress } = makeRes();
  const req = makeReq('DELETE', undefined, headers);
  req.params = { id };
  await handler(req, asExpress);
  return res;
}

function stubRole(role: string) {
  single.mockResolvedValue({
    data: { role, first_name: 'Jane', last_name: 'Doe' },
    error: null,
  });
}

// withAuth calls is_active and the handler calls delete_user through the same
// rpc: the fake answers each one separately.
function stubDeletion(deletion: { data: unknown; error: unknown }) {
  rpc.mockImplementation(async (name: string) =>
    name === 'delete_user' ? deletion : { data: true, error: null },
  );
}

function expectNothingDeleted() {
  expect(rpc).not.toHaveBeenCalledWith('delete_user', expect.anything());
}

let query: ReturnType<typeof stubSignedInSupabase>;

beforeEach(() => {
  stubSupabaseEnv();
  query = stubSignedInSupabase(
    { getUser, rpc, single, from, createClient },
    { maybeSingle },
  );
  maybeSingle.mockResolvedValue({ data: { role: 'user' }, error: null });
  getUser.mockResolvedValue({
    data: { user: { id: adminId, email: 'admin@example.com' } },
    error: null,
  });
  stubRole('admin');
  stubDeletion({ data: 'deleted', error: null });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('DELETE /api/users/:id', () => {
  it('should delete the target user and answer 204', async () => {
    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(204);
    expect(res.end).toHaveBeenCalled();
    expect(rpc).toHaveBeenLastCalledWith('delete_user', {
      p_user_id: targetId,
    });
  });

  it('should delete as the caller, never with the service role', async () => {
    await callHandler();

    expect(createClient).toHaveBeenLastCalledWith(
      expect.any(String),
      'anon-key',
      expect.objectContaining({
        global: { headers: { Authorization: 'Bearer valid-token' } },
      }),
    );
  });

  it('should read the role of the target before deleting', async () => {
    await callHandler();

    expect(from).toHaveBeenLastCalledWith('profiles');
    expect(query.select).toHaveBeenLastCalledWith('role');
    expect(query.eq).toHaveBeenLastCalledWith('id', targetId);
  });

  // Fails closed: any role but 'user' is refused.
  it.each(['admin', null])(
    'should refuse to delete a target with role %j',
    async (role) => {
      maybeSingle.mockResolvedValue({ data: { role }, error: null });

      const res = await callHandler();

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Admin accounts cannot be deleted',
      });
      expectNothingDeleted();
    },
  );

  it('should return 404 when the target has no profile', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'User not found' });
    expectNothingDeleted();
  });

  it('should return 500 without deleting when the read fails', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: new Error('down') });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(500);
    expectNothingDeleted();
  });

  // The target became an admin after the API read their role.
  it('should refuse when the database finds an admin target', async () => {
    stubDeletion({ data: 'target_is_admin', error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Admin accounts cannot be deleted',
    });
  });

  // The session of the admin must survive the deletion of someone else.
  it('should leave the session cookies alone', async () => {
    const res = await callHandler();

    expectNoSessionCookie(res);
  });

  it('should forbid caching the response', async () => {
    const res = await callHandler();

    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });

  // An uppercase id is the same user for Postgres.
  it.each([adminId, adminId.toUpperCase()])(
    'should refuse an admin deleting themselves (%s)',
    async (id) => {
      const res = await callHandler(id);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        message: 'You cannot delete your own account',
      });
      expectNothingDeleted();
    },
  );

  // The invalid id shows that the role is checked first.
  it('should return 403 to a user who is not an admin', async () => {
    stubRole('user');

    const res = await callHandler('abc');

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'Admin access required' });
    expectNothingDeleted();
  });

  it('should return 403 when the caller is blocked', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
    expectNothingDeleted();
  });

  it('should return 401 when there is no token', async () => {
    const res = await callHandler(targetId, {});

    expect(res.status).toHaveBeenCalledWith(401);
    expectNothingDeleted();
  });

  it('should return 404 without deleting when the id is not a uuid', async () => {
    const res = await callHandler('abc');

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'User not found' });
    expectNothingDeleted();
  });

  it('should return 404 when no user has the id', async () => {
    stubDeletion({ data: 'not_found', error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'User not found' });
  });

  it.each(['forbidden', null, true])(
    'should return 403 when the database answers %j',
    async (data) => {
      stubDeletion({ data, error: null });

      const res = await callHandler();

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        message: 'User cannot be deleted',
      });
    },
  );

  it('should return 429 on a Supabase rate limit', async () => {
    stubDeletion({
      data: null,
      error: new AuthApiError('slow down', 429, 'over_request_rate_limit'),
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(429);
  });

  it('should return the generic 500 when the deletion fails', async () => {
    stubDeletion({ data: null, error: new Error('db.internal:5432 down') });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('db.internal');
  });
});
