import type { Request, Response } from 'express';
import type { AuthContext } from './auth.js';
import { isUuid } from '../../shared/products.js';

// The one answer of the admin-only user endpoints to anyone else.
export function sendAdminRequired(res: Response) {
  return res.status(403).json({ message: 'Admin access required' });
}

export function sendUserNotFound(res: Response) {
  return res.status(404).json({ message: 'User not found' });
}

// Common start of the /api/users/:id handlers: returns the target id, or
// undefined after answering. Fails closed: only the 'admin' role may go on, and
// before the id is read.
export function requireAdminTargetId(
  req: Request,
  res: Response,
  auth: Pick<AuthContext, 'role'>,
): string | undefined {
  if (auth.role !== 'admin') {
    sendAdminRequired(res);
    return undefined;
  }
  const { id } = req.params;
  if (!isUuid(id)) {
    sendUserNotFound(res);
    return undefined;
  }
  return id;
}
