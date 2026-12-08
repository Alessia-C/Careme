import type { Request, Response } from 'express';
import {
  requireAccessToken,
  withAuth,
  type AuthContext,
} from '../../_lib/auth.js';
import { createUserClient, sendQueryError } from '../../_lib/supabase.js';
import { sendAdminRequired, sendUserNotFound } from '../../_lib/users.js';
import { isUuid } from '../../../shared/products.js';

const sendAdminTarget = (res: Response) =>
  res.status(403).json({ message: 'Admin accounts cannot be deleted' });

async function deleteTarget(res: Response, token: string, id: string) {
  // Acts as the caller, never with the service role, so RLS applies to the read
  // and the database function checks everything again. The casts are the same
  // justified exception as the other 'profiles' and rpc ones: the generated DB
  // types are still empty.
  const supabase = createUserClient(token);
  const { data: target, error: readError } = await supabase
    .from('profiles' as never)
    .select('role')
    .eq('id', id)
    .maybeSingle();
  if (readError) {
    return sendQueryError(res, readError);
  }
  if (!target) {
    return sendUserNotFound(res);
  }
  // Admins can only be blocked. Fails closed: only a 'user' can be deleted.
  // Without generated DB types `target` has no type, and only 'user' passes.
  if ((target as { role?: unknown }).role !== 'user') {
    return sendAdminTarget(res);
  }

  const { data: outcome, error } = await supabase.rpc(
    'delete_user' as never,
    { p_user_id: id } as never,
  );
  if (error) {
    return sendQueryError(res, error);
  }
  // The three refusals below mean that something changed after the checks above.
  if (outcome === 'not_found') {
    return sendUserNotFound(res);
  }
  if (outcome === 'target_is_admin') {
    return sendAdminTarget(res);
  }
  // Fails closed on anything else, e.g. the session of the caller ended.
  if (outcome !== 'deleted') {
    return res.status(403).json({ message: 'User cannot be deleted' });
  }

  return res.status(204).end();
}

function removeUser(req: Request, res: Response, auth: AuthContext) {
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

  return deleteTarget(res, requireAccessToken(req), id);
}

// The method is checked by withMethods in _router.ts.
export default withAuth(removeUser);
