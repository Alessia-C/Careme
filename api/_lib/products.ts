import type { Response } from 'express';

// One answer for a malformed id, a missing product and another user's product,
// so it never tells whether an id exists.
export function sendProductNotFound(res: Response) {
  return res.status(404).json({ message: 'Product not found' });
}
