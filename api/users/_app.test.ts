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
// route tests (which call the handler directly) cannot see: routing, the query
// string, the 404 and the order of the middleware.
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

let server: Awaited<ReturnType<typeof startTestServer>>;

beforeAll(async () => {
  server = await startTestServer(app);
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  stubSupabaseEnv();
  stubSignedInSupabase({ getUser, rpc, single, from, createClient });
  single.mockResolvedValue({
    data: { role: 'admin', first_name: 'Jane', last_name: 'Doe' },
    error: null,
  });
  rpc.mockImplementation(async (name: string) => ({
    data: name === 'list_users' ? { users: [], total: 0 } : true,
    error: null,
  }));
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

function send(method: string, path: string, authorization = 'Bearer token') {
  return fetch(`${server.baseUrl}${path}`, {
    method,
    headers: { authorization },
  });
}

describe('users app', () => {
  it('should list the users on GET /api/users', async () => {
    const res = await send('GET', '/api/users?limit=5&offset=5');

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(await res.json()).toEqual({ users: [], total: 0 });
    expect(rpc).toHaveBeenLastCalledWith('list_users', {
      p_limit: 5,
      p_offset: 5,
      p_search: null,
    });
  });

  it('should answer 401 without a session', async () => {
    const res = await send('GET', '/api/users', '');

    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  // An empty object stops at the validation, before anything is created: it
  // shows that POST reaches the handler with its body parsed.
  it('should reach the user creation on POST /api/users', async () => {
    const res = await fetch(`${server.baseUrl}/api/users`, {
      method: 'POST',
      headers: {
        authorization: 'Bearer token',
        'content-type': 'application/json',
      },
      body: '{}',
    });

    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      message: 'First name is required (max 50 characters)',
    });
  });

  it.each(['PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'])(
    'should answer 405 to %s',
    async (method) => {
      const res = await send(method, '/api/users');

      expect(res.status).toBe(405);
    },
  );

  // An empty object stops at the validation, before anything is written: it
  // shows that PUT reaches the handler with its id and parsed body.
  it('should reach the user update on PUT /api/users/:id', async () => {
    const res = await fetch(
      `${server.baseUrl}/api/users/123e4567-e89b-42d3-a456-426614174000`,
      {
        method: 'PUT',
        headers: {
          authorization: 'Bearer token',
          'content-type': 'application/json',
        },
        body: '{}',
      },
    );

    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      message: 'First name is required (max 50 characters)',
    });
  });

  it('should reach the user deletion on DELETE /api/users/:id', async () => {
    const id = '123e4567-e89b-42d3-a456-426614174000';
    // The role of the target, read before the deletion.
    stubSignedInSupabase(
      { getUser, rpc, single, from, createClient },
      {
        maybeSingle: vi
          .fn()
          .mockResolvedValue({ data: { role: 'user' }, error: null }),
      },
    );
    single.mockResolvedValue({
      data: { role: 'admin', first_name: 'Jane', last_name: 'Doe' },
      error: null,
    });
    rpc.mockImplementation(async (name: string) => ({
      data: name === 'delete_user' ? 'deleted' : true,
      error: null,
    }));

    const res = await send('DELETE', `/api/users/${id}`);

    expect(res.status).toBe(204);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(rpc).toHaveBeenLastCalledWith('delete_user', { p_user_id: id });
  });

  // A malformed id stops before the database function: it shows that GET
  // reaches the handler with its id.
  it('should reach the user detail on GET /api/users/:id', async () => {
    single.mockResolvedValue({
      data: { role: 'admin', first_name: 'Jane', last_name: 'Doe' },
      error: null,
    });

    const res = await send('GET', '/api/users/some-id');

    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ message: 'User not found' });
  });

  it.each(['POST', 'PATCH', 'OPTIONS', 'HEAD'])(
    'should answer 405 to %s on a single user',
    async (method) => {
      const res = await send(method, '/api/users/some-id');

      expect(res.status).toBe(405);
    },
  );

  it.each(['/api/users/some-id/extra', '/api/Users'])(
    'should answer 404 with a JSON body on %s',
    async (path) => {
      const res = await send('GET', path);

      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ message: 'Not found' });
    },
  );
});
