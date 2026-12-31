// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Express } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeReq, makeRes, startTestServer } from './test-helpers.js';

// Guard for "MAINTENANCE_MODE closes every endpoint": it finds the functions
// that Vercel deploys and calls each one. A function added later and not
// covered makes this test fail.
const apiDir = fileURLToPath(new URL('..', import.meta.url));

// Vercel deploys every .ts file of api/ that does not start with _ (nor does
// any folder on its path) and is not a test.
function findFunctions(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('_')) {
      return [];
    }
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return findFunctions(path);
    }
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')
      ? [path]
      : [];
  });
}

const functions = findFunctions(apiDir);
const health = join(apiDir, 'health.ts');
const closed = functions.filter((file) => file !== health);

const isExpressApp = (handler: unknown): handler is Express =>
  typeof handler === 'function' && 'listen' in handler;

async function loadHandler(file: string) {
  const module: { default: unknown } = await import(pathToFileURL(file).href);
  return module.default;
}

// The status of the answer of a function, whichever way it is built.
async function statusOf(file: string) {
  const handler = await loadHandler(file);
  if (isExpressApp(handler)) {
    const server = await startTestServer(handler);
    try {
      return (await fetch(`${server.baseUrl}/`)).status;
    } finally {
      server.close();
    }
  }
  // A standalone function (withSentry, Vercel helpers): called with fakes.
  const { res } = makeRes();
  // The cast is justified: the fakes have only what the functions call.
  await (handler as (req: unknown, res: unknown) => unknown)(
    makeReq('GET'),
    res,
  );
  return res.status.mock.calls[0]?.[0];
}

describe('MAINTENANCE_MODE coverage', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('finds the functions Vercel deploys, health included', () => {
    expect(functions).toContain(health);
    expect(closed.length).toBeGreaterThanOrEqual(8);
  });

  it.each(closed.map((file) => [file.replace(apiDir, 'api/'), file]))(
    '%s answers 503',
    async (_name, file) => {
      vi.stubEnv('MAINTENANCE_MODE', '1');

      expect(await statusOf(file)).toBe(503);
    },
  );

  // UptimeRobot must keep seeing the site: health stays outside the mode.
  it('keeps GET /api/health answering 200', async () => {
    vi.stubEnv('MAINTENANCE_MODE', '1');

    expect(await statusOf(health)).toBe(200);
    expect(readFileSync(health, 'utf8')).not.toContain('maintenance');
  });
});
