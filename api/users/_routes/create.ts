import type { Request, Response } from 'express';
import {
  isAccountLimitError,
  reportAccountRefusal,
  sendAccountLimitReached,
} from '../../_lib/accounts.js';
import {
  handleTokenAndBody,
  withAuth,
  type AuthContext,
} from '../../_lib/auth.js';
import { sendTooManyRequests } from '../../_lib/http.js';
import { getResetPageUrl } from '../../_lib/reset-page.js';
import { reportError } from '../../_lib/sentry.js';
import {
  createAdminClient,
  createAnonClient,
  createUserClient,
  isRateLimitError,
  sendQueryError,
} from '../../_lib/supabase.js';
import { sendAdminRequired } from '../../_lib/users.js';
import {
  invalid,
  parseProfileNames,
  type Parsed,
} from '../../_lib/validation.js';
import {
  hasNulCharacter,
  isRole,
  isUserStatus,
  normalizeEmail,
  validateEmail,
  type Role,
  type UserStatus,
} from '../../../shared/validation.js';

const DUPLICATE_EMAIL_CODES = ['email_exists', 'user_already_exists'];
// Supabase checks addresses more strictly than validateEmail. The email is the
// only free text it validates here, so these are the client's fault.
const REJECTED_EMAIL_CODES = ['email_address_invalid', 'validation_failed'];

type NewUser = {
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: UserStatus;
};

function parseNewUser(body: Record<string, unknown>): Parsed<NewUser> {
  const names = parseProfileNames(body.first_name, body.last_name);
  if (!names.ok) {
    return names;
  }
  const { email, role, status } = body;
  if (
    typeof email !== 'string' ||
    hasNulCharacter(email) ||
    !validateEmail(email)
  ) {
    return invalid('Invalid email');
  }
  if (!isRole(role)) {
    return invalid('Role must be user or admin');
  }
  if (!isUserStatus(status)) {
    return invalid('Status must be active or blocked');
  }
  return {
    ok: true,
    value: {
      ...names.value,
      email: normalizeEmail(email),
      role,
      status,
    },
  };
}

// Acts as the caller, so RLS and prevent_privilege_change check again that they
// are an admin. A row hidden by RLS would update nothing without an error:
// .single() turns zero rows into one.
async function saveRoleAndStatus(
  token: string,
  userId: string,
  { role, status }: NewUser,
) {
  // The casts are the same justified exception as the other 'profiles' ones: the
  // generated DB types are still empty.
  const { error } = await createUserClient(token)
    .from('profiles' as never)
    .update({ role, status } as never)
    .eq('id', userId)
    .select('id')
    .single();
  return error;
}

// Undoes a creation that could not be completed, with one retry. A user left
// behind is active with the default role, so it must be removed by hand: Sentry
// gets the id only, never the email or the names.
async function deleteNewUser(userId: string) {
  const admin = createAdminClient();
  const firstAttempt = await admin.deleteUser(userId);
  if (!firstAttempt.error) {
    return;
  }
  const { error } = await admin.deleteUser(userId);
  if (error) {
    await reportError(
      new Error('Failed to delete a partially created user'),
      'delete-orphan-user',
      { userId, code: error.code },
    );
  }
}

// The account already exists, so a failure is not an error of the request: it
// only tells the admin that the email did not leave. A rate limit is expected
// and is not reported.
async function sendRecoveryEmail(
  userId: string,
  email: string,
  resetPageUrl: string,
): Promise<boolean> {
  const { error } = await createAnonClient().auth.resetPasswordForEmail(email, {
    redirectTo: resetPageUrl,
  });
  if (!error) {
    return true;
  }
  if (!isRateLimitError(error)) {
    // Auth messages can quote the address: only the id and the code are sent.
    await reportError(
      new Error('Failed to send the recovery email to a new user'),
      'new-user-recovery-email',
      { userId, code: error.code },
    );
  }
  return false;
}

// No password: the new user sets one through the recovery link, so there is no
// secret to generate. The role and status are not sent here, because
// handle_new_user takes only the names from the metadata.
async function saveUser(res: Response, token: string, newUser: NewUser) {
  const { firstName, lastName, email, role, status } = newUser;
  // A blocked user gets no email. Read before the creation, so a missing APP_URL
  // fails without leaving an account behind.
  const resetPageUrl = status === 'active' ? getResetPageUrl() : undefined;
  const { data, error } = await createAdminClient().createUser({
    email,
    firstName,
    lastName,
  });
  if (error) {
    if (error.code && DUPLICATE_EMAIL_CODES.includes(error.code)) {
      return res.status(409).json({ message: 'Email already registered' });
    }
    if (error.code && REJECTED_EMAIL_CODES.includes(error.code)) {
      return res.status(400).json({ message: 'Invalid email' });
    }
    if (isRateLimitError(error)) {
      return sendTooManyRequests(res);
    }
    if (isAccountLimitError(error)) {
      await reportAccountRefusal('create-user', error.code);
      return sendAccountLimitReached(res);
    }
    // Not rethrown as it is: an Auth message can quote the address, and
    // errorHandler would send it to Sentry.
    throw new Error(
      `Failed to create the user (code ${error.code}, status ${error.status})`,
    );
  }

  const userId = data.user.id;
  // Always, also for the default values: createUser bypasses the database, so
  // this is the only check it makes on the caller.
  const updateError = await saveRoleAndStatus(token, userId, newUser);
  if (updateError) {
    await deleteNewUser(userId);
    return sendQueryError(res, updateError);
  }

  const recoveryEmailSent = resetPageUrl
    ? await sendRecoveryEmail(userId, email, resetPageUrl)
    : false;

  return res.status(201).json({
    user: {
      id: userId,
      first_name: firstName,
      last_name: lastName,
      email,
      role,
      status,
    },
    recoveryEmailSent,
  });
}

async function createUser(req: Request, res: Response, auth: AuthContext) {
  // The response is about another person's account: no cache may keep it.
  res.setHeader('Cache-Control', 'no-store');

  // Fails closed: only the 'admin' role may go on, and before the body is read.
  if (auth.role !== 'admin') {
    return sendAdminRequired(res);
  }

  return handleTokenAndBody(req, res, (token, body) => {
    const parsedUser = parseNewUser(body);
    if (!parsedUser.ok) {
      return res.status(400).json({ message: parsedUser.message });
    }
    return saveUser(res, token, parsedUser.value);
  });
}

export default withAuth(createUser);
