import type { NextFunction, Request, Response } from 'express';

// Only a hint for clients and crawlers: the frontend ignores it and shows the
// maintenance page on its own (see apiFetch.ts).
const RETRY_AFTER_SECONDS = '600';

const OFF_VALUES = ['', '0', 'false'];

// Read at every request, not once at load: it costs nothing, and the tests set
// the variable per case. On Vercel the value only changes with a redeploy.
// Any value that is not clearly "off" turns the mode on: a typo shows at once
// as the maintenance page, while a typo that was ignored would leave the site
// open for writing in the middle of a migration.
export function isMaintenanceMode() {
  const value = process.env.MAINTENANCE_MODE?.trim().toLowerCase();
  return value !== undefined && !OFF_VALUES.includes(value);
}

// Only the members used, so it takes the Express response and the Vercel one
// (api/sentry-test.ts is not an Express app) without a cast.
interface ServiceUnavailableResponse {
  setHeader(name: string, value: string): unknown;
  status(code: number): { json(body: unknown): unknown };
}

// Same { message } body as the other errors of http.ts. It is not reported to
// Sentry: it is expected, and every request would raise an event.
export function sendServiceUnavailable(res: ServiceUnavailableResponse) {
  res.setHeader('Retry-After', RETRY_AFTER_SECONDS);
  res.setHeader('Cache-Control', 'no-store');
  return res
    .status(503)
    .json({ message: 'Service under maintenance, please try again later' });
}

// First middleware of every app (see createApp): nothing of the request is
// read, no token is checked and Supabase is never called while the site is
// closed. api/health.ts does not use it on purpose: UptimeRobot keeps reading
// it.
export function maintenance(_req: Request, res: Response, next: NextFunction) {
  if (isMaintenanceMode()) {
    sendServiceUnavailable(res);
    return;
  }
  next();
}
