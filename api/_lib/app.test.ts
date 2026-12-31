// @vitest-environment node
import { Router } from 'express';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createApp } from './app.js';
import { startTestServer } from './test-helpers.js';
import accountApp from '../account/_app.js';
import authApp from '../auth/_app.js';
import productsApp from '../products/_app.js';

// Real HTTP: checks the wiring the factory is responsible for, with a fake
// router so no domain logic is involved.
const reached = vi.fn();
const router = Router();
router.get('/ok', (_req, res) => {
  reached();
  res.json({ ok: true });
});
router.get('/boom', () => {
  throw new Error('boom');
});

let server: Awaited<ReturnType<typeof startTestServer>>;

beforeAll(async () => {
  server = await startTestServer(
    createApp({ prefix: '/api/fake', router, bodyLimit: '1kb' }),
  );
});

afterAll(() => {
  server.close();
});

describe('createApp', () => {
  it('serves the router without x-powered-by or ETag', async () => {
    const res = await fetch(`${server.baseUrl}/api/fake/ok`);

    expect(res.status).toBe(200);
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(res.headers.get('etag')).toBeNull();
  });

  it('answers 404 JSON for an unknown path', async () => {
    const res = await fetch(`${server.baseUrl}/api/fake/missing`);

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
  });

  it('answers a generic 500 when a handler throws', async () => {
    const res = await fetch(`${server.baseUrl}/api/fake/boom`);

    expect(res.status).toBe(500);
  });

  it('rejects a body over bodyLimit', async () => {
    const res = await fetch(`${server.baseUrl}/api/fake/ok`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'x'.repeat(2000) }),
    });

    // errorHandler answers 400 for a too large body (the 415 is for an
    // unsupported charset or encoding).
    expect(res.status).toBe(400);
  });

  it('does not match the prefix with a different case', async () => {
    reached.mockClear();
    const res = await fetch(`${server.baseUrl}/API/FAKE/ok`);

    expect(res.status).toBe(404);
    expect(reached).not.toHaveBeenCalled();
  });
});

describe.each([
  ['auth', authApp, '/API/AUTH/me'],
  ['account', accountApp, '/API/ACCOUNT'],
  ['products', productsApp, '/API/PRODUCTS'],
])('%s app prefix case', (_name, app, path) => {
  it('answers 404 JSON for an upper-case prefix', async () => {
    const domainServer = await startTestServer(app);
    try {
      const res = await fetch(`${domainServer.baseUrl}${path}`);

      expect(res.status).toBe(404);
      expect(res.headers.get('content-type')).toContain('application/json');
    } finally {
      domainServer.close();
    }
  });
});

describe('createApp in maintenance mode', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    reached.mockClear();
  });

  it('answers 503 before the router, with Retry-After and no-store', async () => {
    vi.stubEnv('MAINTENANCE_MODE', '1');

    const res = await fetch(`${server.baseUrl}/api/fake/ok`);

    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('600');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      message: 'Service under maintenance, please try again later',
    });
    expect(reached).not.toHaveBeenCalled();
  });

  it('answers 503, not 404, for an unknown path', async () => {
    vi.stubEnv('MAINTENANCE_MODE', '1');

    const res = await fetch(`${server.baseUrl}/api/fake/missing`);

    expect(res.status).toBe(503);
  });

  // The middleware comes before the body parser: nothing of the request is
  // read while the site is closed.
  it('answers 503, not 400, for a malformed or oversized body', async () => {
    vi.stubEnv('MAINTENANCE_MODE', '1');
    const post = (body: string) =>
      fetch(`${server.baseUrl}/api/fake/ok`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      });

    expect((await post('{not json')).status).toBe(503);
    expect(
      (await post(JSON.stringify({ text: 'x'.repeat(2000) }))).status,
    ).toBe(503);
  });

  it('sets no cookie and no x-powered-by', async () => {
    vi.stubEnv('MAINTENANCE_MODE', '1');

    const res = await fetch(`${server.baseUrl}/api/fake/ok`);

    expect(res.headers.get('set-cookie')).toBeNull();
    expect(res.headers.get('x-powered-by')).toBeNull();
  });

  it('serves the router again when the mode is off', async () => {
    vi.stubEnv('MAINTENANCE_MODE', 'false');

    const res = await fetch(`${server.baseUrl}/api/fake/ok`);

    expect(res.status).toBe(200);
  });
});
