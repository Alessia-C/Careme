import type { Response } from 'express';
import { MAX_ACCOUNTS } from '../../shared/accounts.js';
import { reportError } from './sentry.js';

// Auth hides the error of the BEFORE INSERT trigger on profiles (LP002) behind
// its own generic one, so the SQLSTATE never reaches the API: the code and the
// message are all there is to go by. Any other failure of handle_new_user looks
// the same, which is accepted: the answer is a generic refusal either way.
const AUTH_DATABASE_ERROR = /^Database error (saving|creating) new user$/;

export function isAccountLimitError(
  error: { code?: string; message?: string } | null,
): boolean {
  return (
    error?.code === 'unexpected_failure' &&
    AUTH_DATABASE_ERROR.test(error.message ?? '')
  );
}

// The generic refusal hides the reason, so a flood that closes signup, or a
// real failure of handle_new_user that looks the same, would go unnoticed: this
// is the only trace. Only the source and the code are sent, never the Auth
// message, which can quote the address.
export async function reportAccountRefusal(
  source: 'signup' | 'create-user',
  code: string | undefined,
) {
  await reportError(
    new Error('User creation refused: account limit or database error'),
    'account-limit',
    { source, code },
  );
}

// For the admin creation only: the caller is an admin, so the real reason is
// no secret. Signup answers with a generic message instead.
export function sendAccountLimitReached(res: Response) {
  return res.status(409).json({
    message: `Account limit reached (max ${MAX_ACCOUNTS})`,
  });
}
