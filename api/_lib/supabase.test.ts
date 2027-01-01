import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAdminClient,
  createAnonClient,
  createAuthClient,
  createUserClient,
  isRateLimitError,
  sendQueryError,
} from './supabase.js';
import { makeRes, stubSupabaseEnv } from './test-helpers.js';

// vi.mock is hoisted above the imports, so the fake must be created with
// vi.hoisted to already exist when the mock factory runs.
const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));

vi.mock('@supabase/supabase-js', () => ({ createClient }));

// The module is mocked above: the real error class is needed to build the same
// object a query returns.
const { PostgrestError } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

function makeQueryError(code: string) {
  return new PostgrestError({ message: 'failed', details: '', hint: '', code });
}

beforeEach(() => {
  stubSupabaseEnv();
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe.each([
  ['createAnonClient', () => createAnonClient()],
  ['createUserClient', () => createUserClient('user-jwt')],
])('%s - environment', (_name, create) => {
  it.each(['SUPABASE_URL', 'SUPABASE_ANON_KEY'])(
    'should throw when %s is missing',
    (name) => {
      vi.stubEnv(name, '');

      expect(create).toThrow('Missing Supabase environment variables');
      expect(createClient).not.toHaveBeenCalled();
    },
  );
});

describe('createAnonClient', () => {
  it('should build the client with the anon key and no stored session', () => {
    createAnonClient();

    expect(createClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'anon-key',
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  });
});

describe('createAuthClient', () => {
  const auth = {
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    refreshSession: vi.fn(),
    setSession: vi.fn(),
    updateUser: vi.fn(),
    admin: { signOut: vi.fn(), deleteUser: vi.fn() },
  };

  beforeEach(() => {
    createClient.mockReturnValue({ auth, from: vi.fn(), rpc: vi.fn() });
  });

  it('should build the client with the secret key and the IP of the caller', () => {
    createAuthClient('203.0.113.7');

    expect(createClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'secret-key',
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { 'Sb-Forwarded-For': '203.0.113.7' } },
      },
    );
  });

  // Every request builds its own client: a module-level cache would give a user
  // the address of the one who came before.
  it('should send each caller its own IP', () => {
    createAuthClient('203.0.113.7');
    createAuthClient('198.51.100.9');

    const headers = createClient.mock.calls.map(
      ([, , options]) => options.global.headers,
    );
    expect(headers).toEqual([
      { 'Sb-Forwarded-For': '203.0.113.7' },
      { 'Sb-Forwarded-For': '198.51.100.9' },
    ]);
  });

  it('should send no header when the IP is unknown', () => {
    createAuthClient(null);

    expect(createClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'secret-key',
      expect.objectContaining({ global: { headers: {} } }),
    );
  });

  // The secret key bypasses RLS: no query and no other admin call may be
  // reachable from the client.
  it('should expose only the Auth calls the public endpoints use', () => {
    const client = createAuthClient('203.0.113.7');

    expect(Object.keys(client)).toEqual(['auth']);
    expect(Object.keys(client.auth)).toEqual([
      'signUp',
      'signInWithPassword',
      'resetPasswordForEmail',
      'refreshSession',
      'setSession',
      'updateUser',
      'admin',
    ]);
    expect(Object.keys(client.auth.admin)).toEqual(['signOut']);
  });

  it('should pass the arguments to the Auth client', () => {
    const client = createAuthClient(null);

    client.auth.admin.signOut('user-jwt', 'local');
    client.auth.updateUser({ password: 'Valid123!' });

    expect(auth.admin.signOut).toHaveBeenCalledWith('user-jwt', 'local');
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'Valid123!' });
  });

  // Without a JWT the library would send the secret key as the bearer.
  it.each(['', undefined])(
    'should refuse to sign out with the JWT %j',
    (jwt) => {
      const client = createAuthClient(null);

      // The cast is the point: a token read from a cookie may be undefined.
      expect(() => client.auth.admin.signOut(jwt as string)).toThrow(
        'admin.signOut needs the JWT of the session',
      );
      expect(auth.admin.signOut).not.toHaveBeenCalled();
    },
  );

  it.each(['SUPABASE_URL', 'SUPABASE_SECRET_KEY'])(
    'should throw when %s is missing',
    (name) => {
      vi.stubEnv(name, '');

      expect(() => createAuthClient(null)).toThrow(
        'Missing Supabase environment variables',
      );
      expect(createClient).not.toHaveBeenCalled();
    },
  );
});

describe('createUserClient', () => {
  it('should send the access token as the Authorization header', () => {
    createUserClient('user-jwt');

    expect(createClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'anon-key',
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: 'Bearer user-jwt' } },
      },
    );
  });

  it('should build a new client on every call', () => {
    createUserClient('first-jwt');
    createUserClient('second-jwt');

    expect(createClient).toHaveBeenCalledTimes(2);
  });
});

describe('createAdminClient', () => {
  const admin = {
    createUser: vi.fn(),
    deleteUser: vi.fn(),
    updateUserById: vi.fn(),
    listUsers: vi.fn(),
  };

  beforeEach(() => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
    createClient.mockReturnValue({ auth: { admin }, from: vi.fn() });
  });

  it('should build the client with the service role key', () => {
    createAdminClient();

    expect(createClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'service-key',
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  });

  const newAuthUser = {
    email: 'anna@example.com',
    firstName: 'Anna',
    lastName: 'Rossi',
  };

  // A wider object, such as a request body, must not set a password or a role.
  it('should send no attribute beyond the email and the names', () => {
    const wider = { ...newAuthUser, role: 'service_role', password: 'x' };

    createAdminClient().createUser(wider);

    expect(Object.keys(admin.createUser.mock.calls[0][0])).toEqual([
      'email',
      'email_confirm',
      'user_metadata',
    ]);
  });

  // The service role bypasses RLS: nothing else of the client may be reachable.
  it('should expose only the Auth admin calls the app needs', () => {
    expect(Object.keys(createAdminClient())).toEqual([
      'createUser',
      'deleteUser',
      'banUser',
      'unbanUser',
      'logSecurityEvent',
    ]);
  });

  // A block lasts one year (8760 hours); profiles.status stays blocked after it.
  it('should ban a user for one year and nothing else', () => {
    createAdminClient().banUser('user-1');

    expect(admin.updateUserById).toHaveBeenCalledWith('user-1', {
      ban_duration: '8760h',
    });
  });

  it('should lift the ban of a user', () => {
    createAdminClient().unbanUser('user-1');

    expect(admin.updateUserById).toHaveBeenCalledWith('user-1', {
      ban_duration: 'none',
    });
  });

  it('should pass the calls to the Auth admin API', () => {
    const client = createAdminClient();

    client.createUser(newAuthUser);
    client.deleteUser('user-2');

    expect(admin.createUser).toHaveBeenCalledWith({
      email: 'anna@example.com',
      email_confirm: true,
      user_metadata: { first_name: 'Anna', last_name: 'Rossi' },
    });
    expect(admin.deleteUser).toHaveBeenCalledWith('user-2');
  });

  // The only table the service role can reach, and only to insert: .from and
  // .rpc of the client stay out of reach.
  it('should insert the three columns of a security event and nothing else', () => {
    const abortSignal = vi.fn();
    const insert = vi.fn().mockReturnValue({ abortSignal });
    const from = vi.fn().mockReturnValue({ insert });
    createClient.mockReturnValue({ auth: { admin }, from });
    const wider = {
      eventType: 'login_failed',
      userId: null,
      ip: '203.0.113.0',
      email: 'jane@example.com',
      password: 'x',
    } as const;

    createAdminClient().logSecurityEvent(wider);

    expect(from).toHaveBeenCalledWith('security_events');
    expect(insert).toHaveBeenCalledWith({
      event_type: 'login_failed',
      user_id: null,
      ip: '203.0.113.0',
    });
  });

  // The log is awaited inside public endpoints: a database that hangs must not
  // hold a login, a reset or a password change until the function times out.
  it('should give up on the insert after a few seconds', () => {
    const abortSignal = vi.fn();
    const insert = vi.fn().mockReturnValue({ abortSignal });
    createClient.mockReturnValue({
      auth: { admin },
      from: vi.fn().mockReturnValue({ insert }),
    });

    createAdminClient().logSecurityEvent({
      eventType: 'login_failed',
      userId: null,
      ip: null,
    });

    expect(abortSignal).toHaveBeenCalledOnce();
    expect(abortSignal.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
  });

  it.each(['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'])(
    'should throw when %s is missing',
    (name) => {
      vi.stubEnv(name, '');

      expect(createAdminClient).toThrow(
        'Missing Supabase environment variables',
      );
      expect(createClient).not.toHaveBeenCalled();
    },
  );
});

describe('isRateLimitError', () => {
  it.each(['over_email_send_rate_limit', 'over_request_rate_limit'])(
    'should return true for %s',
    (code) => {
      expect(isRateLimitError({ code })).toBe(true);
    },
  );

  it.each([
    ['null', null],
    ['an error without a code', {}],
    ['another error code', { code: 'invalid_credentials' }],
  ])('should return false for %s', (_label, error) => {
    expect(isRateLimitError(error)).toBe(false);
  });
});

describe('sendQueryError', () => {
  it.each(['over_email_send_rate_limit', 'over_request_rate_limit'])(
    'should answer 429 for %s',
    (code) => {
      const { res, asExpress } = makeRes();

      sendQueryError(asExpress, makeQueryError(code));

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Too many requests, please try again later',
      });
    },
  );

  // The same object, not a copy or a wrapper: Sentry scrubs the row data only
  // from the original database error.
  it('should rethrow any other error unchanged, without answering', () => {
    const { res, asExpress } = makeRes();
    const error = makeQueryError('23505');
    let thrown: unknown;

    try {
      sendQueryError(asExpress, error);
    } catch (caught) {
      thrown = caught;
    }

    expect(thrown).toBe(error);
    expect(res.status).not.toHaveBeenCalled();
  });
});
