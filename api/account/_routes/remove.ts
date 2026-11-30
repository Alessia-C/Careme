import type { Request, Response } from 'express';
import {
  clearSessionCookies,
  requireAccessToken,
  withAuth,
  type AuthContext,
} from '../../_lib/auth.js';
import { sendTooManyRequests, withMethod } from '../../_lib/http.js';
import { createUserClient, isRateLimitError } from '../../_lib/supabase.js';

const ADMIN_MESSAGE = 'Admins cannot delete their own account';
const REFUSED_MESSAGE = 'Account cannot be deleted';

async function removeAccount(req: Request, res: Response, auth: AuthContext) {
  // The response clears the session cookies: no cache may keep it.
  res.setHeader('Cache-Control', 'no-store');

  // Fails closed: only the 'user' role may go on. The database function checks
  // it again, together with the account status.
  if (auth.role !== 'user') {
    return res.status(403).json({ message: ADMIN_MESSAGE });
  }

  // Nothing from the request says which account to delete: the function takes
  // no parameter and reads the id from the JWT of the caller.
  // The cast is the same justified exception as for is_active: the generated DB
  // types are still empty.
  const supabase = createUserClient(requireAccessToken(req));
  const { data: deleted, error } = await supabase.rpc(
    'delete_own_account' as never,
  );
  if (isRateLimitError(error)) {
    return sendTooManyRequests(res);
  }
  if (error) {
    throw error;
  }
  // The role or the status changed after withAuth read them.
  if (deleted !== true) {
    return res.status(403).json({ message: REFUSED_MESSAGE });
  }

  // Only now: after a failure the user is still logged in and can retry.
  clearSessionCookies(res);
  return res.status(204).end();
}

export default withMethod('DELETE', withAuth(removeAccount));
