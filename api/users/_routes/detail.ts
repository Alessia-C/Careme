import type { Request, Response } from 'express';
import {
  requireAccessToken,
  withAuth,
  type AuthContext,
} from '../../_lib/auth.js';
import { createUserClient, sendQueryError } from '../../_lib/supabase.js';
import {
  requireAdminTargetId,
  sendAdminRequired,
  sendUserNotFound,
} from '../../_lib/users.js';
import { isObject } from '../../../shared/validation.js';

async function getUserDetail(req: Request, res: Response, auth: AuthContext) {
  // The response holds the email of another person: no cache may keep it.
  res.setHeader('Cache-Control', 'no-store');

  // The database function checks the role again, with the status and the
  // session.
  const id = requireAdminTargetId(req, res, auth);
  if (id === undefined) {
    return;
  }

  // Acts as the caller, never with the service role. The casts are the same
  // justified exception as the other rpc ones: the generated DB types are still
  // empty.
  const supabase = createUserClient(requireAccessToken(req));
  const { data, error } = await supabase.rpc(
    'get_user' as never,
    { p_user_id: id } as never,
  );
  if (error) {
    return sendQueryError(res, error);
  }

  // The role or the session changed after withAuth read them.
  const result: unknown = data;
  if (result === null) {
    return sendAdminRequired(res);
  }
  if (isObject(result) && result.user === null) {
    return sendUserNotFound(res);
  }
  if (!isObject(result) || !isObject(result.user)) {
    throw new Error('Unexpected get_user result');
  }

  return res.status(200).json({ user: result.user });
}

// The method is checked by withMethods in _router.ts.
export default withAuth(getUserDetail);
