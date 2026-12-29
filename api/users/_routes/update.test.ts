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
import route from './update.js';

// vi.mock is hoisted above the imports, so the fakes must be created with
// vi.hoisted to already exist when the mock factory runs.
const {
  getUser,
  rpc,
  single,
  maybeSingle,
  update,
  from,
  createClient,
  updateAuthUser,
  captureException,
  flush,
} = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  single: vi.fn(),
  maybeSingle: vi.fn(),
  update: vi.fn(),
  from: vi.fn(),
  createClient: vi.fn(),
  updateAuthUser: vi.fn(),
  captureException: vi.fn(),
  flush: vi.fn(),
}));

vi.mock('@sentry/node', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sentry/node')>()),
  captureException,
  flush,
}));

vi.mock('@supabase/supabase-js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@supabase/supabase-js')>()),
  createClient,
}));

const adminId = 'aaaaaaaa-e89b-42d3-a456-426614174000';
const targetId = '123e4567-e89b-42d3-a456-426614174000';
const validHeaders = { authorization: 'Bearer valid-token' };
const validBody = {
  first_name: 'Anna',
  last_name: 'Bianchi',
  status: 'active',
};
const savedUser = { id: targetId, role: 'user', ...validBody };

const handler = withErrorHandler(route);

async function callHandler(
  body: unknown = validBody,
  id: string = targetId,
  headers: Record<string, string> = validHeaders,
) {
  const { res, asExpress } = makeRes();
  const req = makeReq('PUT', body, headers);
  req.params = { id };
  await handler(req, asExpress);
  return res;
}

let query: ReturnType<typeof stubSignedInSupabase>;

// The service role client is a different one: only its key gives access to the
// Auth admin API.
function stubAdminApi() {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  const callerClient = createClient();
  createClient.mockImplementation((_url: string, key: string) =>
    key === 'service-key'
      ? { auth: { admin: { updateUserById: updateAuthUser } } }
      : callerClient,
  );
  updateAuthUser.mockResolvedValue({ data: { user: {} }, error: null });
}

beforeEach(() => {
  stubSupabaseEnv();
  query = stubSignedInSupabase(
    { getUser, rpc, single, from, createClient },
    { update, maybeSingle },
  );
  stubAdminApi();
  getUser.mockResolvedValue({
    data: { user: { id: adminId, email: 'admin@example.com' } },
    error: null,
  });
  stubRole(single, 'admin');
  update.mockReturnValue(query);
  maybeSingle.mockResolvedValue({ data: savedUser, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('PUT /api/users/:id', () => {
  it('should update the target user and return it with 200', async () => {
    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ user: savedUser });
    expect(from).toHaveBeenCalledWith('profiles');
    expect(update).toHaveBeenCalledWith(validBody);
    expect(query.eq).toHaveBeenCalledWith('id', targetId);
  });

  it('should save the blocked status', async () => {
    await callHandler({ ...validBody, status: 'blocked' });

    expect(update).toHaveBeenCalledWith({ ...validBody, status: 'blocked' });
  });

  it('should trim the names before saving them', async () => {
    await callHandler({
      ...validBody,
      first_name: '  Anna ',
      last_name: ' Bianchi  ',
    });

    expect(update).toHaveBeenCalledWith(validBody);
  });

  // Response time requirement: nothing but one write besides what withAuth does.
  it('should write with a single query', async () => {
    await callHandler();

    expect(update).toHaveBeenCalledTimes(1);
    expect(maybeSingle).toHaveBeenCalledTimes(1);
  });

  it('should forbid caching the response', async () => {
    const res = await callHandler();

    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });

  it('should return 401 when there is no token', async () => {
    const res = await callHandler(validBody, targetId, {});

    expect(res.status).toHaveBeenCalledWith(401);
    expect(update).not.toHaveBeenCalled();
  });

  it('should return 403 when the caller is blocked', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
    expect(update).not.toHaveBeenCalled();
  });

  // The invalid id and body show that the role is checked first.
  it('should return 403 to a user who is not an admin', async () => {
    stubRole(single, 'user');

    const res = await callHandler({}, 'abc');

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'Admin access required' });
    expect(update).not.toHaveBeenCalled();
  });

  it('should return 415 when the body is not JSON', async () => {
    const res = await callHandler(validBody, targetId, {
      ...validHeaders,
      'content-type': 'text/plain',
    });

    expect(res.status).toHaveBeenCalledWith(415);
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    ['the first name is missing', { first_name: undefined }, 'First name'],
    ['the last name is blank', { last_name: '   ' }, 'Last name'],
    ['the first name is too long', { first_name: 'a'.repeat(51) }, 'First'],
    ['the status is missing', { status: undefined }, 'Status must be'],
    ['the status is unknown', { status: 'deleted' }, 'Status must be'],
    ['the email is sent', { email: 'new@example.com' }, 'can be updated'],
    ['the role is sent', { role: 'admin' }, 'can be updated'],
  ])('should return 400 when %s', async (_reason, override, message) => {
    const res = await callHandler({ ...validBody, ...override });

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: expect.stringContaining(message),
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('should return 404 without a query when the id is not a uuid', async () => {
    const res = await callHandler(validBody, 'abc');

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'User not found' });
    expect(update).not.toHaveBeenCalled();
  });

  it('should return 404 when no row is updated', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'User not found' });
  });

  // An uppercase id is the same user for Postgres.
  it.each([adminId, adminId.toUpperCase()])(
    'should refuse an admin blocking themselves (%s)',
    async (id) => {
      const res = await callHandler({ ...validBody, status: 'blocked' }, id);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        message: 'You cannot block your own account',
      });
      expect(update).not.toHaveBeenCalled();
    },
  );

  it('should let an admin update their own names', async () => {
    const res = await callHandler(validBody, adminId);

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('should return 429 on a Supabase rate limit', async () => {
    maybeSingle.mockResolvedValue({
      data: null,
      // The shape of a query error, of which only the code is read.
      error: { code: 'over_request_rate_limit', message: 'slow down' },
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(429);
  });

  it('should return the generic 500 when the update fails', async () => {
    maybeSingle.mockResolvedValue({
      data: null,
      error: new Error('db.internal:5432 down'),
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('db.internal');
  });

  describe('ban on Supabase Auth', () => {
    it('should ban the user for one year when blocking', async () => {
      await callHandler({ ...validBody, status: 'blocked' });

      expect(updateAuthUser).toHaveBeenCalledWith(targetId, {
        ban_duration: '8760h',
      });
    });

    it('should lift the ban when the status is active', async () => {
      await callHandler();

      expect(updateAuthUser).toHaveBeenCalledWith(targetId, {
        ban_duration: 'none',
      });
    });

    // The profile is written first: it is the source of truth.
    it('should not touch Auth when the profile is not saved', async () => {
      maybeSingle.mockResolvedValue({ data: null, error: null });

      await callHandler({ ...validBody, status: 'blocked' });

      expect(updateAuthUser).not.toHaveBeenCalled();
    });

    it('should not use the service role for a non-admin', async () => {
      stubRole(single, 'user');

      await callHandler({ ...validBody, status: 'blocked' });

      expect(updateAuthUser).not.toHaveBeenCalled();
      expect(createClient).not.toHaveBeenCalledWith(
        expect.anything(),
        'service-key',
        expect.anything(),
      );
    });

    // The status stays saved, so the admin can retry: the call is idempotent.
    it.each(['blocked', 'active'])(
      'should report it and answer 500 with a retry message when the %s sync fails',
      async (status) => {
        updateAuthUser.mockResolvedValue({
          data: { user: null },
          error: new AuthApiError('failed', 500, 'unexpected_failure'),
        });

        const res = await callHandler({ ...validBody, status });

        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({
          message: expect.stringContaining('try again'),
        });
        expect(captureException).toHaveBeenCalledTimes(1);
      },
    );

    it('should not put the email or the names in the Sentry report', async () => {
      updateAuthUser.mockResolvedValue({
        data: { user: null },
        error: new AuthApiError('Anna Bianchi', 500, 'unexpected_failure'),
      });

      await callHandler({ ...validBody, status: 'blocked' });

      expect(JSON.stringify(captureException.mock.calls)).not.toContain('Anna');
    });
  });
});
