// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, expect, it, vi } from 'vitest';
import handler from '../health.js';

const fromRoot = (path: string) =>
  fileURLToPath(new URL(`../../${path}`, import.meta.url));

describe('GET /api/health', () => {
  it('answers 200 with an ok status and an ISO timestamp', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));

    // Casts: the handler reads nothing from req and only calls res.status().
    handler({} as VercelRequest, { status } as unknown as VercelResponse);

    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({
      status: 'ok',
      timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/),
    });
  });
});

// It was public and queried the database with the service role (issue #246).
describe('the removed /api/supabase-ping', () => {
  it.each(['api/supabase-ping.ts', 'docs/api/supabase-ping.md'])(
    'has no %s',
    (path) => {
      expect(existsSync(fromRoot(path))).toBe(false);
    },
  );

  it.each([
    'README.md',
    'docs/api/README.md',
    'docs/api/health.md',
    'docs/api/openapi.yaml',
  ])('is not mentioned by %s', (path) => {
    expect(readFileSync(fromRoot(path), 'utf8')).not.toContain('supabase-ping');
  });
});
