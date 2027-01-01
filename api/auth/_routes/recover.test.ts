import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  makeReq,
  makeRes,
  stubCaptcha,
  stubSupabaseEnv,
  withErrorHandler,
} from '../../_lib/test-helpers.js';
import route from './recover.js';

// vi.mock is hoisted above the imports, so the fake must be created with
// vi.hoisted to already exist when the mock factory runs.
const { resetPasswordForEmail, createClient } = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({ createClient }));

// The log has its own tests (security-events.test.ts): here only the calls of
// the route are checked.
const { logSecurityEvent } = vi.hoisted(() => ({
  logSecurityEvent: vi.fn(),
}));

// getForwardedIp stays real: the tests check the address that reaches Supabase.
vi.mock('../../_lib/security-events.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../_lib/security-events.js')>()),
  logSecurityEvent,
}));

const validBody = {
  email: 'test@example.com',
  captchaToken: 'captcha-token',
};
const GENERIC_RESPONSE = {
  message:
    'If the email is registered, you will receive a link to reset your password',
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
  vi.stubEnv('APP_URL', 'https://careme.example.com');
  createClient.mockReturnValue({ auth: { resetPasswordForEmail } });
  resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('POST /api/auth/recover - request shape', () => {
  it('should return 405 for a method other than POST', async () => {
    const res = await callHandler('GET', validBody);

    expect(res.status).toHaveBeenCalledWith(405);
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'not an object'],
  ])('should return 400 when the body is %s', async (_label, body) => {
    const res = await callHandler('POST', body);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/recover - validation', () => {
  it.each([
    ['missing', undefined],
    ['malformed', 'no-at-sign'],
    ['blank', '   '],
    ['not a string', 123],
  ])(
    'should return 400 and not call Supabase when the email is %s',
    async (_label, email) => {
      const res = await callHandler('POST', { email });

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ message: 'Invalid email' });
      expect(resetPasswordForEmail).not.toHaveBeenCalled();
    },
  );
});

describe('POST /api/auth/recover - captcha', () => {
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
      expect(resetPasswordForEmail).not.toHaveBeenCalled();
      expect(logSecurityEvent).not.toHaveBeenCalled();
    },
  );

  it('should return a generic 400 and not call Supabase when Cloudflare rejects the token', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ success: false }),
    });

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('should return 503 and not call Supabase when Cloudflare cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('should check the email before calling Cloudflare', async () => {
    const res = await callHandler('POST', {
      ...validBody,
      email: 'no-at-sign',
    });

    expect(res.json).toHaveBeenCalledWith({ message: 'Invalid email' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/recover - successful request', () => {
  it('should return the generic 200 for a valid email', async () => {
    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(GENERIC_RESPONSE);
  });

  it('should normalize the email and send the link to the app reset page', async () => {
    await callHandler('POST', { ...validBody, email: '  Test@Example.COM ' });

    expect(resetPasswordForEmail).toHaveBeenCalledTimes(1);
    expect(resetPasswordForEmail).toHaveBeenCalledWith('test@example.com', {
      redirectTo: 'https://careme.example.com/reset-password',
    });
  });

  it('should ignore a redirectTo sent by the caller', async () => {
    // A caller-controlled address would send the reset token to another site.
    await callHandler('POST', {
      ...validBody,
      redirectTo: 'https://evil.example.org/steal',
    });

    const [, options] = resetPasswordForEmail.mock.calls[0];
    expect(options).toEqual({
      redirectTo: 'https://careme.example.com/reset-password',
    });
  });

  it('should answer the same for an email that is not registered', async () => {
    // Supabase reports success for an unknown email as well: the handler must
    // not add any difference of its own.
    const registered = await callHandler('POST', validBody);
    const unknown = await callHandler('POST', {
      ...validBody,
      email: 'nobody@example.com',
    });

    expect(unknown.status).toHaveBeenCalledWith(200);
    expect(unknown.json.mock.calls).toEqual(registered.json.mock.calls);
  });
});

describe('POST /api/auth/recover - rate limit', () => {
  it.each(['over_email_send_rate_limit', 'over_request_rate_limit'])(
    'should return 429 when Supabase reports %s',
    async (code) => {
      resetPasswordForEmail.mockResolvedValue({ data: null, error: { code } });

      const res = await callHandler('POST', validBody);

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Too many requests, please try again later',
      });
    },
  );
});

describe('POST /api/auth/recover - unexpected failures', () => {
  it('should return a generic 500 when Supabase fails unexpectedly', async () => {
    resetPasswordForEmail.mockResolvedValue({
      data: null,
      error: new Error('connection refused to db.internal:5432'),
    });

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      status: 'error',
      message: 'Internal server error',
    });
  });

  it('should return a generic 500 when APP_URL is missing', async () => {
    vi.stubEnv('APP_URL', '');

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('should return a generic 500 when the Supabase env vars are missing', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', '');

    const res = await callHandler('POST', validBody);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/recover - security log', () => {
  // The user is not looked up: the log must not say which emails are registered.
  it('should log the request without a user', async () => {
    await callHandler('POST', validBody);

    expect(logSecurityEvent).toHaveBeenCalledOnce();
    expect(logSecurityEvent).toHaveBeenCalledWith(
      expect.anything(),
      'password_reset_requested',
    );
  });

  it('should log the same for an email that is not registered', async () => {
    await callHandler('POST', { ...validBody, email: 'nobody@example.com' });

    expect(logSecurityEvent).toHaveBeenCalledWith(
      expect.anything(),
      'password_reset_requested',
    );
  });

  it('should not log an invalid email', async () => {
    await callHandler('POST', { email: 'no-at-sign' });

    expect(logSecurityEvent).not.toHaveBeenCalled();
  });

  it('should not log a rate limit', async () => {
    resetPasswordForEmail.mockResolvedValue({
      data: null,
      error: { code: 'over_email_send_rate_limit' },
    });

    await callHandler('POST', validBody);

    expect(logSecurityEvent).not.toHaveBeenCalled();
  });

  it('should not log an unexpected failure', async () => {
    resetPasswordForEmail.mockResolvedValue({
      data: null,
      error: new Error('connection refused'),
    });

    await callHandler('POST', validBody);

    expect(logSecurityEvent).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/recover - client IP', () => {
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
