import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  makeReq,
  makeRes,
  stubCaptcha,
  stubSupabaseEnv,
  withErrorHandler,
} from '../../_lib/test-helpers.js';
import route from './signup.js';

// vi.mock is hoisted above the imports, so the fake must be created with
// vi.hoisted to already exist when the mock factory runs.
const { signUp, createClient, captureException, flush } = vi.hoisted(() => ({
  signUp: vi.fn(),
  createClient: vi.fn(),
  captureException: vi.fn(),
  flush: vi.fn(),
}));

vi.mock('@sentry/node', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sentry/node')>()),
  captureException,
  flush,
}));

vi.mock('@supabase/supabase-js', () => ({ createClient }));

const validBody = {
  email: 'test@example.com',
  password: 'Valid123!',
  firstName: 'Test',
  lastName: 'User',
  captchaToken: 'captcha-token',
};

let fetchMock: ReturnType<typeof stubCaptcha>;
const handler = withErrorHandler(route);

async function callHandler(method: string, body: unknown) {
  const { res, asExpress } = makeRes();
  await handler(makeReq(method, body), asExpress);
  return res;
}

beforeEach(() => {
  stubSupabaseEnv();
  fetchMock = stubCaptcha();
  createClient.mockReturnValue({ auth: { signUp } });
  signUp.mockResolvedValue({
    data: { user: { identities: [{ id: '1' }] } },
    error: null,
  });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('POST /api/auth/signup - request shape', () => {
  it('should return 405 for a method other than POST', async () => {
    const res = await callHandler('GET', validBody);

    expect(res.status).toHaveBeenCalledWith(405);
    expect(signUp).not.toHaveBeenCalled();
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'not an object'],
  ])('should return 400 when the body is %s', async (_label, body) => {
    const res = await callHandler('POST', body);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(signUp).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/signup - validation', () => {
  it.each([
    ['firstName missing', { ...validBody, firstName: undefined }, 'First name'],
    ['firstName blank', { ...validBody, firstName: '   ' }, 'First name'],
    ['firstName not a string', { ...validBody, firstName: 42 }, 'First name'],
    ['lastName missing', { ...validBody, lastName: undefined }, 'Last name'],
    ['lastName blank', { ...validBody, lastName: '' }, 'Last name'],
    [
      'firstName too long',
      { ...validBody, firstName: 'a'.repeat(51) },
      'First name',
    ],
    [
      'lastName too long',
      { ...validBody, lastName: 'a'.repeat(51) },
      'Last name',
    ],
    [
      'firstName with a NUL character',
      { ...validBody, firstName: 'a\u0000b' },
      'First name',
    ],
    [
      'lastName with a NUL character',
      { ...validBody, lastName: 'a\u0000b' },
      'Last name',
    ],
    ['email missing', { ...validBody, email: undefined }, 'Invalid email'],
    ['email malformed', { ...validBody, email: 'no-at-sign' }, 'Invalid email'],
    ['email not a string', { ...validBody, email: 123 }, 'Invalid email'],
    ['password missing', { ...validBody, password: undefined }, 'password'],
    ['password too weak', { ...validBody, password: 'weak' }, 'password'],
    ['password not a string', { ...validBody, password: 12345678 }, 'password'],
  ])(
    'should return 400 and not call Supabase when %s',
    async (_label, body, expectedMessage) => {
      const res = await callHandler('POST', body);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: expect.stringContaining(expectedMessage),
      });
      expect(signUp).not.toHaveBeenCalled();
    },
  );
});

describe('POST /api/auth/signup - captcha', () => {
  it.each([
    ['missing', undefined],
    ['not a string', 123],
    ['empty', ''],
  ])(
    'should return a generic 400 and not call Supabase when the token is %s',
    async (_label, captchaToken) => {
      const res = await callHandler('POST', { ...validBody, captchaToken });

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Captcha verification failed',
      });
      expect(signUp).not.toHaveBeenCalled();
    },
  );

  it('should return a generic 400 and not call Supabase when Cloudflare rejects the token', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ success: false }),
    });

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('should return 503 and not call Supabase when Cloudflare cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('should check the body before calling Cloudflare', async () => {
    const res = await callHandler('POST', {
      ...validBody,
      email: 'no-at-sign',
    });

    expect(res.json).toHaveBeenCalledWith({ message: 'Invalid email' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should not send the token to Supabase', async () => {
    await callHandler('POST', validBody);

    expect(JSON.stringify(signUp.mock.calls)).not.toContain('captcha-token');
  });
});

describe('POST /api/auth/signup - successful signup', () => {
  it('should return 201 for a valid request', async () => {
    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({ message: 'Signup successful' });
  });

  it('should normalize the email and trim the names', async () => {
    await callHandler('POST', {
      ...validBody,
      email: '  Test@Example.COM ',
      firstName: ' Test ',
      lastName: ' User ',
    });

    expect(signUp).toHaveBeenCalledTimes(1);
    expect(signUp).toHaveBeenCalledWith({
      email: 'test@example.com',
      password: validBody.password,
      options: { data: { first_name: 'Test', last_name: 'User' } },
    });
  });

  it('should accept names of 50 characters, counted after trimming', async () => {
    const name = 'a'.repeat(50);

    const res = await callHandler('POST', {
      ...validBody,
      firstName: ` ${name} `,
      lastName: name,
    });

    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('should send only first_name and last_name as metadata', async () => {
    // role and status are user-controlled if forwarded: they must never reach
    // Supabase, the database defaults decide them.
    await callHandler('POST', {
      ...validBody,
      role: 'admin',
      status: 'active',
    });

    const [{ options }] = signUp.mock.calls[0];
    expect(Object.keys(options.data)).toEqual(['first_name', 'last_name']);
  });
});

describe('POST /api/auth/signup - duplicate email', () => {
  it('should return a generic 400 when Supabase reports an existing user', async () => {
    signUp.mockResolvedValue({
      data: { user: null },
      error: { code: 'user_already_exists' },
    });

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Unable to complete signup',
    });
  });

  it('should return the same generic 400 when the user has no identities', async () => {
    // Supabase hides duplicates behind a fake success when email confirmation
    // is on.
    signUp.mockResolvedValue({
      data: { user: { identities: [] } },
      error: null,
    });

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Unable to complete signup',
    });
  });
});

describe('POST /api/auth/signup - account limit', () => {
  // Oversized signups must look like a duplicate email: a different answer
  // would tell which emails exist once the limit is reached.
  it('should return the same generic 400 as a duplicate email', async () => {
    signUp.mockResolvedValue({
      data: { user: null },
      error: {
        code: 'unexpected_failure',
        status: 500,
        message: 'Database error saving new user',
      },
    });

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Unable to complete signup',
    });
  });

  // The generic answer hides a real database failure too, so Sentry must hear
  // about it, with no email or name.
  it('should report it to Sentry with the error code only', async () => {
    signUp.mockResolvedValue({
      data: { user: null },
      error: {
        code: 'unexpected_failure',
        status: 500,
        message: 'Database error saving new user',
      },
    });

    await callHandler('POST', validBody);

    expect(captureException).toHaveBeenCalledTimes(1);
    const [error, options] = captureException.mock.calls[0];
    expect(error.message).toBe(
      'User creation refused: account limit or database error',
    );
    expect(options).toEqual({
      tags: { context: 'account-limit' },
      extra: { source: 'signup', code: 'unexpected_failure' },
    });
  });

  it('should not report a duplicate email to Sentry', async () => {
    signUp.mockResolvedValue({
      data: { user: null },
      error: { code: 'user_already_exists' },
    });

    await callHandler('POST', validBody);

    expect(captureException).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/signup - rate limit', () => {
  it.each(['over_email_send_rate_limit', 'over_request_rate_limit'])(
    'should return 429 when Supabase reports %s',
    async (code) => {
      signUp.mockResolvedValue({
        data: { user: null },
        error: { code },
      });

      const res = await callHandler('POST', validBody);

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Too many requests, please try again later',
      });
    },
  );
});

describe('POST /api/auth/signup - unexpected failures', () => {
  it('should return a generic 500 when Supabase fails unexpectedly', async () => {
    signUp.mockResolvedValue({
      data: { user: null },
      error: new Error('connection refused to db.internal:5432'),
    });

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      status: 'error',
      message: 'Internal server error',
    });
  });

  it('should return a generic 500 when the Supabase env vars are missing', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', '');

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(signUp).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/signup - client IP', () => {
  // Without it Supabase counts every user under the one IP of the server.
  it('should forward the client IP to Supabase Auth', async () => {
    const { asExpress } = makeRes();

    await handler(
      makeReq('POST', validBody, { 'x-vercel-forwarded-for': '203.0.113.7' }),
      asExpress,
    );

    expect(createClient).toHaveBeenCalledWith(
      expect.any(String),
      'secret-key',
      expect.objectContaining({
        global: { headers: { 'Sb-Forwarded-For': '203.0.113.7' } },
      }),
    );
  });
});
