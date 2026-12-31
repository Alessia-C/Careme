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
import route from './create.js';

// vi.mock is hoisted above the imports, so the fakes must be created with
// vi.hoisted to already exist when the mock factory runs.
const {
  getUser,
  rpc,
  single,
  from,
  createClient,
  createAuthUser,
  deleteAuthUser,
  update,
  updateEq,
  updateSelect,
  updateSingle,
  captureException,
  flush,
  resetPasswordForEmail,
} = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  single: vi.fn(),
  from: vi.fn(),
  createClient: vi.fn(),
  createAuthUser: vi.fn(),
  deleteAuthUser: vi.fn(),
  update: vi.fn(),
  updateEq: vi.fn(),
  updateSelect: vi.fn(),
  updateSingle: vi.fn(),
  captureException: vi.fn(),
  flush: vi.fn(),
  resetPasswordForEmail: vi.fn(),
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

const validHeaders = { authorization: 'Bearer valid-token' };
const validBody = {
  first_name: 'Anna',
  last_name: 'Bianchi',
  email: 'anna@example.com',
  role: 'user',
  status: 'active',
};

const handler = withErrorHandler(route);

async function callHandler(
  body: unknown = validBody,
  headers: Record<string, string> = validHeaders,
) {
  const { res, asExpress } = makeRes();
  await handler(makeReq('POST', body, headers), asExpress);
  return res;
}

// The service role client is a different one: only its key gives access to the
// Auth admin API.
function stubAdminApi() {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  createClient.mockImplementation((_url: string, key: string) =>
    key === 'service-key'
      ? {
          auth: {
            admin: { createUser: createAuthUser, deleteUser: deleteAuthUser },
          },
        }
      : { auth: { getUser, resetPasswordForEmail }, rpc, from },
  );
  createAuthUser.mockResolvedValue({
    data: { user: { id: 'user-2' } },
    error: null,
  });
}

function stubCreateError(status: number, code: string) {
  createAuthUser.mockResolvedValue({
    data: { user: null },
    error: new AuthApiError('failed', status, code),
  });
}

// The update has its own chain, so its result does not mix with the profile
// that withAuth reads through select, eq and single.
function stubProfileUpdate() {
  update.mockReturnValue({ eq: updateEq });
  updateEq.mockReturnValue({ select: updateSelect });
  updateSelect.mockReturnValue({ single: updateSingle });
  updateSingle.mockResolvedValue({ data: { id: 'user-2' }, error: null });
  deleteAuthUser.mockResolvedValue({ data: {}, error: null });
}

// What .single() answers when RLS hides the row: no row was updated.
const noRowError = { code: 'PGRST116', message: 'no rows' };

function stubUpdateError(error: { code: string; message: string }) {
  updateSingle.mockResolvedValue({ data: null, error });
}

beforeEach(() => {
  stubSupabaseEnv();
  stubSignedInSupabase(
    { getUser, rpc, single, from, createClient },
    { update },
  );
  stubProfileUpdate();
  stubAdminApi();
  vi.stubEnv('APP_URL', 'https://careme.example.com');
  resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  stubRole(single, 'admin');
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('POST /api/users', () => {
  it('should forbid caching the response', async () => {
    const res = await callHandler();

    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });

  it('should return 401 when there is no token', async () => {
    const res = await callHandler(validBody, {});

    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('should return 403 when the account is blocked', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(403);
  });

  // The empty body shows that the role is checked before the input.
  it('should return 403 to a user who is not an admin', async () => {
    stubRole(single, 'user');

    const res = await callHandler({});

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'Admin access required' });
    expect(createAuthUser).not.toHaveBeenCalled();
  });

  it('should return 415 when the body is not JSON', async () => {
    const res = await callHandler(validBody, {
      ...validHeaders,
      'content-type': 'text/plain',
    });

    expect(res.status).toHaveBeenCalledWith(415);
  });

  const firstNameError = 'First name is required (max 50 characters)';
  const lastNameError = 'Last name is required (max 50 characters)';
  const roleError = 'Role must be user or admin';
  const statusError = 'Status must be active or blocked';

  it.each([
    ['first_name is missing', { first_name: undefined }, firstNameError],
    ['first_name is blank', { first_name: '  ' }, firstNameError],
    ['first_name is too long', { first_name: 'a'.repeat(51) }, firstNameError],
    ['first_name has a NUL', { first_name: 'a\u0000' }, firstNameError],
    ['last_name is missing', { last_name: undefined }, lastNameError],
    ['last_name is blank', { last_name: '  ' }, lastNameError],
    ['last_name is too long', { last_name: 'a'.repeat(51) }, lastNameError],
    ['last_name has a NUL', { last_name: 'a\u0000' }, lastNameError],
    ['email has a NUL', { email: 'a\u0000@example.com' }, 'Invalid email'],
    ['email is missing', { email: undefined }, 'Invalid email'],
    ['email is malformed', { email: 'anna' }, 'Invalid email'],
    ['role is missing', { role: undefined }, roleError],
    ['role is unknown', { role: 'owner' }, roleError],
    ['status is missing', { status: undefined }, statusError],
    ['status is unknown', { status: 'deleted' }, statusError],
  ])('should return 400 when %s', async (_reason, change, message) => {
    const res = await callHandler({ ...validBody, ...change });

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message });
    expect(createAuthUser).not.toHaveBeenCalled();
  });

  it('should create a confirmed user without a password', async () => {
    await callHandler({
      ...validBody,
      first_name: ' Anna ',
      email: ' Anna@Example.com ',
      password: 'Chosen1!pass',
    });

    expect(createAuthUser).toHaveBeenCalledWith({
      email: 'anna@example.com',
      email_confirm: true,
      user_metadata: { first_name: 'Anna', last_name: 'Bianchi' },
    });
  });

  it('should return 201 with the new user', async () => {
    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({
      user: { id: 'user-2', ...validBody },
      recoveryEmailSent: true,
    });
  });

  it.each(['email_exists', 'user_already_exists'])(
    'should return 409 when Supabase answers %s',
    async (code) => {
      stubCreateError(422, code);

      const res = await callHandler();

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Email already registered',
      });
    },
  );

  it('should return 429 when Supabase rate limits the creation', async () => {
    stubCreateError(429, 'over_request_rate_limit');

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(429);
  });

  it.each(['email_address_invalid', 'validation_failed'])(
    'should return 400 when Supabase answers %s',
    async (code) => {
      stubCreateError(400, code);

      const res = await callHandler();

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ message: 'Invalid email' });
      expect(captureException).not.toHaveBeenCalled();
    },
  );

  it('should return 409 when the account limit is reached', async () => {
    createAuthUser.mockResolvedValue({
      data: { user: null },
      error: new AuthApiError(
        'Database error creating new user',
        500,
        'unexpected_failure',
      ),
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Account limit reached (max 1000)',
    });
    // The answer may hide a real database failure, so Sentry hears about it.
    expect(captureException).toHaveBeenCalledTimes(1);
    const [error, options] = captureException.mock.calls[0];
    expect(error.message).toBe(
      'User creation refused: account limit or database error',
    );
    expect(options).toEqual({
      tags: { context: 'account-limit' },
      extra: { source: 'create-user', code: 'unexpected_failure' },
    });
  });

  it('should return 500 without sending the Auth message to Sentry', async () => {
    createAuthUser.mockResolvedValue({
      data: { user: null },
      error: new AuthApiError(
        'anna@example.com failed',
        500,
        'unexpected_failure',
      ),
    });

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(500);
    expect(captureException).toHaveBeenCalledWith(
      new Error(
        'Failed to create the user (code unexpected_failure, status 500)',
      ),
      expect.anything(),
    );
  });

  // Also for the default values: the update is the only check by the database
  // that the caller is an admin.
  it.each([
    ['user', 'active'],
    ['admin', 'blocked'],
  ])('should save the role %s and status %s', async (role, status) => {
    await callHandler({ ...validBody, role, status });

    expect(from).toHaveBeenCalledWith('profiles');
    expect(update).toHaveBeenCalledWith({ role, status });
    expect(updateEq).toHaveBeenCalledWith('id', 'user-2');
    expect(updateSelect).toHaveBeenCalledWith('id');
    expect(deleteAuthUser).not.toHaveBeenCalled();
  });

  // Blocked, so that no email client is built after the one of the update.
  it('should save them as the caller, never with the service role', async () => {
    await callHandler({ ...validBody, status: 'blocked' });

    expect(createClient).toHaveBeenLastCalledWith(
      'https://example.supabase.co',
      'anon-key',
      expect.objectContaining({
        global: { headers: { Authorization: 'Bearer valid-token' } },
      }),
    );
  });

  it.each([
    ['no row is updated', noRowError],
    ['the update fails', { code: '42501', message: 'denied' }],
  ])('should delete the new user when %s', async (_reason, error) => {
    stubUpdateError(error);

    const res = await callHandler();

    expect(deleteAuthUser).toHaveBeenCalledTimes(1);
    expect(deleteAuthUser).toHaveBeenCalledWith('user-2');
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.status).not.toHaveBeenCalledWith(201);
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('should answer 429 and delete the user on a rate limit', async () => {
    stubUpdateError({ code: 'over_request_rate_limit', message: 'slow down' });

    const res = await callHandler();

    expect(deleteAuthUser).toHaveBeenCalledWith('user-2');
    expect(res.status).toHaveBeenCalledWith(429);
  });

  it('should try the deletion a second time', async () => {
    stubUpdateError(noRowError);
    deleteAuthUser.mockResolvedValueOnce({
      data: null,
      error: new AuthApiError('failed', 500, 'unexpected_failure'),
    });

    await callHandler();

    expect(deleteAuthUser).toHaveBeenCalledTimes(2);
    expect(captureException).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ tags: { context: 'delete-orphan-user' } }),
    );
  });

  it('should report only the id when the user cannot be deleted', async () => {
    stubUpdateError(noRowError);
    deleteAuthUser.mockResolvedValue({
      data: null,
      error: new AuthApiError('anna@example.com', 500, 'unexpected_failure'),
    });

    const res = await callHandler();

    expect(deleteAuthUser).toHaveBeenCalledTimes(2);
    expect(captureException).toHaveBeenCalledWith(
      new Error('Failed to delete a partially created user'),
      {
        tags: { context: 'delete-orphan-user' },
        extra: { userId: 'user-2', code: 'unexpected_failure' },
      },
    );
    expect(flush).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
  });

  function expectCreatedWithoutEmail(res: ReturnType<typeof makeRes>['res']) {
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ recoveryEmailSent: false }),
    );
    expect(deleteAuthUser).not.toHaveBeenCalled();
  }

  it('should send the recovery email to the app reset page', async () => {
    await callHandler({ ...validBody, email: ' Anna@Example.com ' });

    expect(resetPasswordForEmail).toHaveBeenCalledWith('anna@example.com', {
      redirectTo: 'https://careme.example.com/reset-password',
    });
  });

  it('should send no email to a blocked user', async () => {
    const res = await callHandler({ ...validBody, status: 'blocked' });

    expect(resetPasswordForEmail).not.toHaveBeenCalled();
    expectCreatedWithoutEmail(res);
  });

  it.each(['over_email_send_rate_limit', 'over_request_rate_limit'])(
    'should keep the user, without reporting, on %s',
    async (code) => {
      resetPasswordForEmail.mockResolvedValue({ data: null, error: { code } });

      const res = await callHandler();

      expectCreatedWithoutEmail(res);
      expect(captureException).not.toHaveBeenCalled();
    },
  );

  it('should keep the user and report an email failure by id', async () => {
    resetPasswordForEmail.mockResolvedValue({
      data: null,
      error: new AuthApiError('anna@example.com', 500, 'unexpected_failure'),
    });

    const res = await callHandler();

    expectCreatedWithoutEmail(res);
    expect(captureException).toHaveBeenCalledWith(
      new Error('Failed to send the recovery email to a new user'),
      {
        tags: { context: 'new-user-recovery-email' },
        extra: { userId: 'user-2', code: 'unexpected_failure' },
      },
    );
    expect(flush).toHaveBeenCalled();
  });

  // Found before the creation, so no account is left without its email.
  it('should create nothing when APP_URL is missing', async () => {
    vi.stubEnv('APP_URL', '');

    const res = await callHandler();

    expect(res.status).toHaveBeenCalledWith(500);
    expect(createAuthUser).not.toHaveBeenCalled();
  });
});
