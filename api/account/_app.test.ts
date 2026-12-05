// @vitest-environment node
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  startTestServer,
  stubSignedInSupabase,
  stubSupabaseEnv,
} from '../_lib/test-helpers.js';
import app from './_app.js';

// These tests go through a real HTTP server, so they check the wiring that the
// route tests (which call the handlers directly) cannot see: routing, the body
// parser, the 404 and the order of the middleware.
const {
  getUser,
  rpc,
  single,
  maybeSingle,
  update,
  from,
  createClient,
  signInWithPassword,
  updateUser,
  signOut,
} = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  single: vi.fn(),
  maybeSingle: vi.fn(),
  update: vi.fn(),
  from: vi.fn(),
  createClient: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@supabase/supabase-js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@supabase/supabase-js')>()),
  createClient,
}));

let server: Awaited<ReturnType<typeof startTestServer>>;

beforeAll(async () => {
  server = await startTestServer(app);
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  stubSupabaseEnv();
  const query = stubSignedInSupabase(
    { getUser, rpc, single, from, createClient },
    { update, maybeSingle },
  );
  createClient.mockReturnValue({
    auth: { getUser, signInWithPassword, updateUser, admin: { signOut } },
    rpc,
    from,
  });
  signInWithPassword.mockResolvedValue({
    data: {
      user: { id: 'user-1' },
      session: {
        access_token: 'new-access',
        refresh_token: 'new-refresh',
        expires_in: 3600,
        expires_at: 1790003600,
      },
    },
    error: null,
  });
  updateUser.mockResolvedValue({ data: {}, error: null });
  signOut.mockResolvedValue({ error: null });
  update.mockReturnValue(query);
  maybeSingle.mockResolvedValue({
    data: { first_name: 'Anna', last_name: 'Rossi' },
    error: null,
  });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

const validBody = JSON.stringify({ first_name: 'Anna', last_name: 'Rossi' });
const passwordBody = JSON.stringify({
  current_password: 'Current123!',
  new_password: 'Valid123!',
  confirm_password: 'Valid123!',
});

function send(
  method: string,
  path: string,
  body?: string,
  headers: Record<string, string> = {},
) {
  return fetch(`${server.baseUrl}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer valid-token',
      ...headers,
    },
    body,
  });
}

describe('account app - routing', () => {
  it('should return the account on GET /api/account', async () => {
    const res = await send('GET', '/api/account');

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      account: {
        first_name: 'Jane',
        last_name: 'Doe',
        email: 'jane@example.com',
      },
    });
  });

  it('should update the account on PUT /api/account', async () => {
    const res = await send('PUT', '/api/account', validBody);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      account: {
        first_name: 'Anna',
        last_name: 'Rossi',
        email: 'jane@example.com',
      },
    });
  });

  it.each([
    ['a bearer token', {}],
    [
      'the session cookie',
      { authorization: '', cookie: '__Host-sb-access-token=valid-token' },
    ],
  ])(
    'should delete the account on DELETE /api/account with %s',
    async (_credentials, headers) => {
      const res = await send('DELETE', '/api/account', undefined, headers);

      expect(res.status).toBe(204);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.getSetCookie()).toHaveLength(2);
      expect(rpc).toHaveBeenLastCalledWith('delete_own_account');
    },
  );

  it.each(['POST', 'PATCH', 'OPTIONS', 'HEAD'])(
    'should answer 405 to %s on /api/account',
    async (method) => {
      const res = await send(method, '/api/account');

      expect(res.status).toBe(405);
    },
  );

  it('should change the password on POST /api/account/password', async () => {
    const res = await send('POST', '/api/account/password', passwordBody);

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.getSetCookie()).toHaveLength(2);
    expect(await res.json()).toEqual({
      message: 'Password updated',
      expires_at: 1790003600,
    });
  });

  it.each(['GET', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'])(
    'should answer 405 to %s on /api/account/password',
    async (method) => {
      const res = await send(method, '/api/account/password');

      expect(res.status).toBe(405);
      expect(updateUser).not.toHaveBeenCalled();
    },
  );

  it.each([
    '/api/account/unknown',
    '/api/Account',
    '/api/account/Password',
    '/api/account/password/extra',
  ])('should answer 404 with a JSON body on %s', async (path) => {
    const res = await send('GET', path);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: 'Not found' });
  });

  it('should not advertise the framework', async () => {
    const res = await send('GET', '/api/account');

    expect(res.headers.get('x-powered-by')).toBeNull();
  });
});

describe('account app - request body', () => {
  it('should answer 415 to a form-encoded body (CSRF defence)', async () => {
    const res = await send('PUT', '/api/account', 'first_name=x', {
      'content-type': 'application/x-www-form-urlencoded',
    });

    expect(res.status).toBe(415);
    expect(update).not.toHaveBeenCalled();
  });

  it('should answer 400 to malformed JSON', async () => {
    const res = await send('PUT', '/api/account', '{"first_name": ');

    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('should answer 400 to a body above the size limit', async () => {
    const res = await send(
      'PUT',
      '/api/account',
      JSON.stringify({ first_name: 'a'.repeat(20_000) }),
    );

    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('account app - password request body', () => {
  it('should answer 415 to a form-encoded body (CSRF defence)', async () => {
    const res = await send(
      'POST',
      '/api/account/password',
      'current_password=x',
      { 'content-type': 'application/x-www-form-urlencoded' },
    );

    expect(res.status).toBe(415);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('should answer 400 to malformed JSON', async () => {
    const res = await send('POST', '/api/account/password', '{"current_');

    expect(res.status).toBe(400);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });
});

describe('account app - authentication', () => {
  it.each(['GET', 'PUT', 'DELETE'])(
    'should answer 401 to %s without a session',
    async (method) => {
      const body = method === 'PUT' ? validBody : undefined;

      const res = await send(method, '/api/account', body, {
        authorization: '',
      });

      expect(res.status).toBe(401);
      expect(from).not.toHaveBeenCalled();
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it('should answer 401 to a password change without a session', async () => {
    const res = await send('POST', '/api/account/password', passwordBody, {
      authorization: '',
    });

    expect(res.status).toBe(401);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('should answer 403 to a PUT from a blocked account', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const res = await send('PUT', '/api/account', validBody);

    expect(res.status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });
});
