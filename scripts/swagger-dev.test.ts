// @vitest-environment node
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertLocalOnly, createHandler } from './swagger-dev.mjs';

describe('assertLocalOnly', () => {
  it('accepts a plain local environment', () => {
    expect(() => assertLocalOnly({})).not.toThrow();
    expect(() => assertLocalOnly({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => assertLocalOnly({ VERCEL_ENV: 'development' })).not.toThrow();
  });

  it.each([
    { NODE_ENV: 'production' },
    { VERCEL_ENV: 'production' },
    { VERCEL_ENV: 'preview' },
  ])('refuses to start with %j', (env) => {
    expect(() => assertLocalOnly(env)).toThrow(/local development only/);
  });
});

const servers: Server[] = [];

async function listen(server: Server): Promise<string> {
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  // A TCP server that is listening always has an object address.
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

interface Answer {
  status: number | undefined;
  headers: Record<string, unknown>;
  body: string;
}

// node:http and not fetch: it sends the path as written and any Host header.
function call(
  origin: string,
  path: string,
  options: { method?: string; headers?: Record<string, string> } = {},
): Promise<Answer> {
  const { hostname, port } = new URL(origin);
  return new Promise((done, fail) => {
    request({ hostname, port, path, ...options }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () =>
        done({ status: res.statusCode, headers: res.headers, body }),
      );
    })
      .on('error', fail)
      .end();
  });
}

describe('Swagger server', () => {
  const received: string[] = [];
  let apiOrigin = '';
  let readOnly = '';
  let writable = '';

  beforeAll(async () => {
    // A fake API: the tests never reach the real one, nor its database.
    apiOrigin = await listen(
      createServer((req, res) => {
        received.push(`${req.method} ${req.url}`);
        res.writeHead(200, { 'set-cookie': 'a=b' }).end('from the API');
      }),
    );
    readOnly = await listen(createServer(createHandler({ apiOrigin })));
    writable = await listen(
      createServer(createHandler({ apiOrigin, allowWrites: true })),
    );
  });

  afterAll(() => {
    servers.forEach((server) => server.close());
  });

  it.each(['/', '/openapi.yaml', '/swagger-ui.css', '/swagger-ui-bundle.js'])(
    'serves %s with the security headers',
    async (path) => {
      const { status, headers } = await call(readOnly, path);

      expect(status).toBe(200);
      expect(headers).toMatchObject({
        'x-frame-options': 'DENY',
        'content-security-policy': "frame-ancestors 'none'",
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
      });
    },
  );

  it.each(['/package.json', '/../package.json', '/api', '/apix/secret'])(
    'answers 404 to %s',
    async (path) => {
      expect((await call(readOnly, path)).status).toBe(404);
    },
  );

  it('refuses a foreign Host header', async () => {
    const answer = await call(readOnly, '/api/health', {
      headers: { host: 'evil.example' },
    });

    expect(answer.status).toBe(403);
    expect(received).toEqual([]);
  });

  it('forwards a read to the API, cookies included', async () => {
    const answer = await call(readOnly, '/api/products?search=a');

    expect(answer.body).toBe('from the API');
    expect(answer.headers['set-cookie']).toEqual(['a=b']);
    expect(received).toContain('GET /api/products?search=a');
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])(
    'does not forward %s unless writes are allowed',
    async (method) => {
      const answer = await call(readOnly, '/api/account', { method });

      expect(answer.status).toBe(405);
      expect(received).not.toContain(`${method} /api/account`);
    },
  );

  it('forwards a write when they are allowed', async () => {
    const answer = await call(writable, '/api/account', { method: 'DELETE' });

    expect(answer.status).toBe(200);
    expect(received).toContain('DELETE /api/account');
  });

  it('offers "Try it out" on GET only, unless writes are allowed', async () => {
    expect((await call(readOnly, '/')).body).toContain(
      'supportedSubmitMethods: ["get"]',
    );
    expect((await call(writable, '/')).body).toContain(
      'supportedSubmitMethods: ["get","put","post","delete"]',
    );
  });

  it('answers 502 when the API is not running', async () => {
    const closed = createServer();
    const deadOrigin = await listen(closed);
    await new Promise((done) => closed.close(done));
    const orphan = await listen(
      createServer(createHandler({ apiOrigin: deadOrigin })),
    );

    const answer = await call(orphan, '/api/health');

    expect(answer.status).toBe(502);
    expect(answer.body).toContain('start vercel dev');
  });
});
