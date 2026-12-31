// The test lives here because Vercel deploys every other file in api/ as a
// function.
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from '../sentry-test.js';
import { makeReq, makeRes } from './test-helpers.js';

describe('GET /api/sentry-test', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should answer 404 in production without throwing', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const { res } = makeRes();

    // Express fakes: the handler only reads req.url and calls status and json.
    await handler(
      makeReq('GET') as unknown as VercelRequest,
      res as unknown as VercelResponse,
    );

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('should answer 503 in maintenance mode without throwing', async () => {
    vi.stubEnv('MAINTENANCE_MODE', '1');
    vi.stubEnv('VERCEL_ENV', 'preview');
    const { res } = makeRes();

    await handler(
      makeReq('GET') as unknown as VercelRequest,
      res as unknown as VercelResponse,
    );

    expect(res.status).toHaveBeenCalledWith(503);
  });
});
