import type { Request, Response } from 'express';
import {
  requireAccessToken,
  withAuth,
  type AuthContext,
} from '../../_lib/auth.js';
import { createUserClient, sendQueryError } from '../../_lib/supabase.js';
import { sendAdminRequired, sendUserNotFound } from '../../_lib/users.js';
import { isUuid } from '../../../shared/products.js';

async function removeUser(req: Request, res: Response, auth: AuthContext) {
  // The response is about another person's account: no cache may keep it.
  res.setHeader('Cache-Control', 'no-store');

  // Fails closed: only the 'admin' role may go on, and before the id is read.
  if (auth.role !== 'admin') {
    return sendAdminRequired(res);
  }
  const { id } = req.params;
  if (!isUuid(id)) {
    return sendUserNotFound(res);
  }
  // The database refuses it too. Lowercased because Postgres reads an uppercase
  // uuid as the same user.
  if (id.toLowerCase() === auth.id) {
    return res
      .status(403)
      .json({ message: 'You cannot delete your own account' });
  }

  // Acts as the caller, never with the service role: the database function
  // checks again that they are an active admin. The casts are the same justified
  // exception as the other rpc ones: the generated DB types are still empty.
  const supabase = createUserClient(requireAccessToken(req));
  const { data: outcome, error } = await supabase.rpc(
    'delete_user' as never,
    { p_user_id: id } as never,
  );
  if (error) {
    return sendQueryError(res, error);
  }
  if (outcome === 'not_found') {
    return sendUserNotFound(res);
  }
  // Fails closed on anything else: the caller stopped being an admin, or their
  // session ended, after withAuth.
  if (outcome !== 'deleted') {
    return res.status(403).json({ message: 'User cannot be deleted' });
  }

  return res.status(204).end();
}

// The method is checked by withMethods in _router.ts.
export default withAuth(removeUser);
