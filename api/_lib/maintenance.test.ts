// @vitest-environment node
import type { NextFunction, Request } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isMaintenanceMode,
  maintenance,
  sendServiceUnavailable,
} from './maintenance.js';
import { makeReq, makeRes } from './test-helpers.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('isMaintenanceMode', () => {
  it('is off when the variable is not set', () => {
    vi.stubEnv('MAINTENANCE_MODE', undefined);

    expect(isMaintenanceMode()).toBe(false);
  });

  it.each(['', '0', 'false', ' FALSE ', ' 0 '])('is off for "%s"', (value) => {
    vi.stubEnv('MAINTENANCE_MODE', value);

    expect(isMaintenanceMode()).toBe(false);
  });

  it.each(['1', 'true', 'TRUE', ' true '])('is on for "%s"', (value) => {
    vi.stubEnv('MAINTENANCE_MODE', value);

    expect(isMaintenanceMode()).toBe(true);
  });

  // A typo must not silently leave the site open during a migration: it shows
  // at once, as the maintenance page.
  it.each(['yes', 'on', 'flase', 'enabled'])(
    'is on for the unknown value "%s"',
    (value) => {
      vi.stubEnv('MAINTENANCE_MODE', value);

      expect(isMaintenanceMode()).toBe(true);
    },
  );
});

describe('sendServiceUnavailable', () => {
  it('answers 503 with Retry-After, no-store and a message', () => {
    const { res, asExpress } = makeRes();

    sendServiceUnavailable(asExpress);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '600');
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(res.json).toHaveBeenCalledWith({
      message: 'Service under maintenance, please try again later',
    });
  });
});

describe('maintenance middleware', () => {
  const req = makeReq('GET') as Request;

  it('answers 503 and stops the chain when the mode is on', () => {
    vi.stubEnv('MAINTENANCE_MODE', '1');
    const { res, asExpress } = makeRes();
    const next: NextFunction = vi.fn();

    maintenance(req, asExpress, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(next).not.toHaveBeenCalled();
  });

  it('passes the request on when the mode is off', () => {
    vi.stubEnv('MAINTENANCE_MODE', undefined);
    const { res, asExpress } = makeRes();
    const next: NextFunction = vi.fn();

    maintenance(req, asExpress, next);

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });
});
