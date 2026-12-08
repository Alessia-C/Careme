import type { Response } from 'express';

// The one answer of the admin-only user endpoints to anyone else.
export function sendAdminRequired(res: Response) {
  return res.status(403).json({ message: 'Admin access required' });
}
