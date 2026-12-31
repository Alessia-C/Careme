import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  isMaintenanceMode,
  sendServiceUnavailable,
} from './_lib/maintenance.js';
import { withSentry } from './_lib/sentry.js';

export default withSentry((_req: VercelRequest, res: VercelResponse) => {
  // Not an Express app, so createApp does not close it: the same check here.
  if (isMaintenanceMode()) {
    return sendServiceUnavailable(res);
  }
  if (process.env.VERCEL_ENV === 'production') {
    return res.status(404).json({ status: 'error', message: 'Not found' });
  }
  throw new Error('Sentry backend test error');
});
