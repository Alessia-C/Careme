import type { Request, Response } from 'express';
import {
  handleTokenAndBody,
  withAuth,
  type AuthContext,
} from '../../_lib/auth.js';
import { reportError } from '../../_lib/sentry.js';
import {
  createAdminClient,
  createUserClient,
  sendQueryError,
} from '../../_lib/supabase.js';
import { requireAdminTargetId, sendUserNotFound } from '../../_lib/users.js';
import {
  hasFieldOutside,
  invalid,
  parseProfileNames,
  type Parsed,
} from '../../_lib/validation.js';
import { OWN_ACCOUNT_BLOCK_MESSAGE } from '../../../shared/users.js';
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

// Keeps the Supabase Auth ban in line with profiles.status, so a blocked user
// cannot get or renew tokens. It runs on every save, not only when the status
// changes: if a previous call saved the profile but failed here, the admin's
// retry must still reach Auth. Both calls are idempotent. Returns whether Auth
// is in sync. Auth messages can quote the user, so Sentry gets the id and the
// code only.
async function syncAuthBan(id: string, status: UserStatus): Promise<boolean> {
  const admin = createAdminClient();
  const { error } =
    status === 'blocked' ? await admin.banUser(id) : await admin.unbanUser(id);
  if (!error) {
    return true;
  }
  await reportError(
    new Error('Failed to sync the Auth ban with the user status'),
    'sync-user-ban',
    { userId: id, status, code: error.code },
  );
  return false;
}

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

  // profiles.status is the source of truth and is already saved: on a failure
  // it stays as it is and the admin retries.
  if (!(await syncAuthBan(id, changes.status))) {
    return res.status(500).json({
      message:
        'The status was saved but the account ban could not be updated. Please try again.',
    });
  }

  return res.status(200).json({ user });
}

function updateUser(req: Request, res: Response, auth: AuthContext) {
  // The response is about another person's account: no cache may keep it.
  res.setHeader('Cache-Control', 'no-store');

  // Before the body is read: nobody else learns what a valid one looks like.
  const id = requireAdminTargetId(req, res, auth);
  if (id === undefined) {
    return;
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
      return res.status(403).json({ message: OWN_ACCOUNT_BLOCK_MESSAGE });
    }
    return saveChanges(res, token, id, parsed.value);
  });
}

// The method is checked by withMethods in _router.ts.
export default withAuth(updateUser);
