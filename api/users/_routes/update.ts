import type { Request, Response } from 'express';
import {
  handleTokenAndBody,
  withAuth,
  type AuthContext,
} from '../../_lib/auth.js';
import { createUserClient, sendQueryError } from '../../_lib/supabase.js';
import { sendAdminRequired } from '../../_lib/users.js';
import {
  hasFieldOutside,
  invalid,
  parseProfileNames,
  type Parsed,
} from '../../_lib/validation.js';
import { isUuid } from '../../../shared/products.js';
import { isUserStatus, type UserStatus } from '../../../shared/validation.js';

const ALLOWED_FIELDS = ['first_name', 'last_name', 'status'];
const USER_COLUMNS = 'id, first_name, last_name, role, status';

type UserChanges = {
  first_name: string;
  last_name: string;
  status: UserStatus;
};

// An unknown field is refused instead of ignored, as in the account update: an
// admin sending email or role must not believe that it was saved.
function parseUserChanges(body: Record<string, unknown>): Parsed<UserChanges> {
  if (hasFieldOutside(body, ALLOWED_FIELDS)) {
    return invalid('Only first_name, last_name and status can be updated');
  }
  const names = parseProfileNames(body.first_name, body.last_name);
  if (!names.ok) {
    return names;
  }
  const { status } = body;
  if (!isUserStatus(status)) {
    return invalid('Status must be active or blocked');
  }
  const { firstName, lastName } = names.value;
  return {
    ok: true,
    value: { first_name: firstName, last_name: lastName, status },
  };
}

const sendUserNotFound = (res: Response) =>
  res.status(404).json({ message: 'User not found' });

async function saveChanges(
  res: Response,
  token: string,
  id: string,
  changes: UserChanges,
) {
  // Acts as the caller, never with the service role, so RLS and
  // prevent_privilege_change check again that they are an admin. No row means
  // that the user does not exist, or that RLS hid it because the caller stopped
  // being an active admin after withAuth. Both answer 404: telling them apart
  // would cost another query.
  // The casts are the same justified exception as the other 'profiles' ones:
  // the generated DB types are still empty.
  const { data: user, error } = await createUserClient(token)
    .from('profiles' as never)
    .update(changes as never)
    .eq('id', id)
    .select(USER_COLUMNS)
    .maybeSingle();
  if (error) {
    return sendQueryError(res, error);
  }
  if (!user) {
    return sendUserNotFound(res);
  }

  return res.status(200).json({ user });
}

function updateUser(req: Request, res: Response, auth: AuthContext) {
  // The response is about another person's account: no cache may keep it.
  res.setHeader('Cache-Control', 'no-store');

  // Fails closed: only the 'admin' role may go on, and before the id and the
  // body are read.
  if (auth.role !== 'admin') {
    return sendAdminRequired(res);
  }
  const { id } = req.params;
  if (!isUuid(id)) {
    return sendUserNotFound(res);
  }

  return handleTokenAndBody(req, res, (token, body) => {
    const parsed = parseUserChanges(body);
    if (!parsed.ok) {
      return res.status(400).json({ message: parsed.message });
    }
    // The database refuses it too, but with an error that would become a 500.
    // Lowercased because Postgres reads an uppercase uuid as the same user.
    const isOwnAccount = id.toLowerCase() === auth.id;
    if (isOwnAccount && parsed.value.status === 'blocked') {
      return res
        .status(403)
        .json({ message: 'You cannot block your own account' });
    }
    return saveChanges(res, token, id, parsed.value);
  });
}

// The method is checked by withMethods in _router.ts.
export default withAuth(updateUser);
