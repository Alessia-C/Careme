import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requireCaptcha, verifyCaptcha } from './captcha.js';
import { makeReq, makeRes } from './test-helpers.js';

const { reportError } = vi.hoisted(() => ({ reportError: vi.fn() }));

vi.mock('./sentry.js', () => ({ reportError }));

const SITEVERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const fetchMock = vi.fn();

function siteverifyAnswers(body: unknown, ok = true) {
  fetchMock.mockResolvedValue({ ok, json: async () => body });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('TURNSTILE_SECRET_KEY', 'test-secret');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('verifyCaptcha', () => {
  it('should return ok when Cloudflare accepts the token', async () => {
    siteverifyAnswers({ success: true });

    const result = await verifyCaptcha(makeReq('POST'), 'good-token');

    expect(result).toBe('ok');
  });

  it('should send the secret, the token and the client IP to Cloudflare', async () => {
    siteverifyAnswers({ success: true });
    const req = makeReq(
      'POST',
      {},
      { 'x-vercel-forwarded-for': '203.0.113.7' },
    );

    await verifyCaptcha(req, 'good-token');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(SITEVERIFY_URL);
    expect(init.method).toBe('POST');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const sent = new URLSearchParams(init.body);
    expect(sent.get('secret')).toBe('test-secret');
    expect(sent.get('response')).toBe('good-token');
    expect(sent.get('remoteip')).toBe('203.0.113.7');
  });

  it('should leave the IP out when the header is missing', async () => {
    siteverifyAnswers({ success: true });

    await verifyCaptcha(makeReq('POST'), 'good-token');

    const sent = new URLSearchParams(fetchMock.mock.calls[0][1].body);
    expect(sent.has('remoteip')).toBe(false);
  });

  it('should return invalid when Cloudflare rejects the token', async () => {
    siteverifyAnswers({
      success: false,
      'error-codes': ['invalid-input-response'],
    });

    const result = await verifyCaptcha(makeReq('POST'), 'bad-token');

    expect(result).toBe('invalid');
    expect(reportError).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 42, {}, ''])(
    'should return invalid without calling Cloudflare for the token %j',
    async (token) => {
      const result = await verifyCaptcha(makeReq('POST'), token);

      expect(result).toBe('invalid');
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('should return unavailable when the request fails', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));

    const result = await verifyCaptcha(makeReq('POST'), 'good-token');

    expect(result).toBe('unavailable');
    expect(reportError).toHaveBeenCalledWith(
      expect.any(Error),
      'captcha-verification',
    );
  });

  it('should return unavailable when the request times out', async () => {
    fetchMock.mockRejectedValue(new DOMException('timeout', 'TimeoutError'));

    const result = await verifyCaptcha(makeReq('POST'), 'good-token');

    expect(result).toBe('unavailable');
  });

  it('should return unavailable when Cloudflare answers with an error status', async () => {
    siteverifyAnswers({}, false);

    const result = await verifyCaptcha(makeReq('POST'), 'good-token');

    expect(result).toBe('unavailable');
    expect(reportError).toHaveBeenCalled();
  });

  it('should return unavailable when the answer is not a verdict', async () => {
    siteverifyAnswers('not an object');

    const result = await verifyCaptcha(makeReq('POST'), 'good-token');

    expect(result).toBe('unavailable');
  });

  it('should return unavailable without calling Cloudflare when the secret is not set', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '');

    const result = await verifyCaptcha(makeReq('POST'), 'good-token');

    expect(result).toBe('unavailable');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(reportError).toHaveBeenCalled();
  });

  describe('with a Cloudflare test secret', () => {
    const TEST_SECRET = '1x0000000000000000000000000000000AA';

    beforeEach(() => {
      vi.stubEnv('TURNSTILE_SECRET_KEY', TEST_SECRET);
    });

    it('should return unavailable in production, as with a missing secret', async () => {
      vi.stubEnv('VERCEL_ENV', 'production');

      const result = await verifyCaptcha(makeReq('POST'), 'any-token');

      expect(result).toBe('unavailable');
      expect(fetchMock).not.toHaveBeenCalled();
      expect(reportError).toHaveBeenCalled();
    });

    it.each([
      '2x0000000000000000000000000000000AA',
      '3x0000000000000000000000000000000AA',
    ])(
      'should also refuse the other test secret %s in production',
      async (secret) => {
        vi.stubEnv('VERCEL_ENV', 'production');
        vi.stubEnv('TURNSTILE_SECRET_KEY', secret);

        const result = await verifyCaptcha(makeReq('POST'), 'any-token');

        expect(result).toBe('unavailable');
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );

    it.each(['preview', 'development', ''])(
      'should accept it outside production (VERCEL_ENV "%s")',
      async (env) => {
        vi.stubEnv('VERCEL_ENV', env);
        siteverifyAnswers({ success: true });

        const result = await verifyCaptcha(makeReq('POST'), 'any-token');

        expect(result).toBe('ok');
      },
    );

    it('should not refuse a real secret in production', async () => {
      vi.stubEnv('VERCEL_ENV', 'production');
      vi.stubEnv('TURNSTILE_SECRET_KEY', '0x4AAAAAAAexampleRealSecret');
      siteverifyAnswers({ success: true });

      const result = await verifyCaptcha(makeReq('POST'), 'good-token');

      expect(result).toBe('ok');
    });
  });
});

describe('requireCaptcha', () => {
  it('should return true and answer nothing when the token is valid', async () => {
    siteverifyAnswers({ success: true });
    const { res, asExpress } = makeRes();

    const passed = await requireCaptcha(makeReq('POST'), asExpress, 'token');

    expect(passed).toBe(true);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('should answer a generic 400 when the token is invalid', async () => {
    siteverifyAnswers({ success: false });
    const { res, asExpress } = makeRes();

    const passed = await requireCaptcha(makeReq('POST'), asExpress, 'token');

    expect(passed).toBe(false);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Captcha verification failed',
    });
  });

  it('should answer 503 when Cloudflare cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    const { res, asExpress } = makeRes();

    const passed = await requireCaptcha(makeReq('POST'), asExpress, 'token');

    expect(passed).toBe(false);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Captcha verification is unavailable, please try again later',
    });
  });
});
