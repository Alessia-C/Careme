import type { Request, Response } from 'express';
import {
  isAccountLimitError,
  reportAccountRefusal,
} from '../../_lib/accounts.js';
import { requireCaptcha } from '../../_lib/captcha.js';
import {
  sendTooManyRequests,
  withMethod,
  withObjectBody,
} from '../../_lib/http.js';
import { getForwardedIp } from '../../_lib/security-events.js';
import { createAuthClient, isRateLimitError } from '../../_lib/supabase.js';
import { parseProfileNames } from '../../_lib/validation.js';
import {
  PASSWORD_POLICY_MESSAGE,
  normalizeEmail,
  validateEmail,
  validatePassword,
} from '../../../shared/validation.js';

function sendSignupRefused(res: Response) {
  return res.status(400).json({ message: 'Unable to complete signup' });
}

async function handleSignup(
  req: Request,
  res: Response,
  body: Record<string, unknown>,
) {
  const { email, password } = body;

  const names = parseProfileNames(body.firstName, body.lastName);
  if (!names.ok) {
    return res.status(400).json({ message: names.message });
  }
  const { firstName, lastName } = names.value;
  if (typeof email !== 'string' || !validateEmail(email)) {
    return res.status(400).json({ message: 'Invalid email' });
  }
  if (typeof password !== 'string' || !validatePassword(password)) {
    return res.status(400).json({ message: PASSWORD_POLICY_MESSAGE });
  }
  if (!(await requireCaptcha(req, res, body.captchaToken))) {
    return;
  }

  const supabase = createAuthClient(getForwardedIp(req));
  const { data, error } = await supabase.auth.signUp({
    email: normalizeEmail(email),
    password,
    options: {
      data: { first_name: firstName, last_name: lastName },
    },
  });

  const isDuplicateEmail =
    error?.code === 'user_already_exists' ||
    data.user?.identities?.length === 0;
  if (isDuplicateEmail) {
    return sendSignupRefused(res);
  }

  // The account limit shares the answer of a duplicate email on purpose: once
  // the limit is reached a duplicate gets no insert, so a different answer for
  // a new email would tell which emails exist. Not exact for an unconfirmed
  // duplicate, which may still get a 201 (to check on a preview, #304).
  if (isAccountLimitError(error)) {
    await reportAccountRefusal('signup', error?.code);
    return sendSignupRefused(res);
  }

  if (isRateLimitError(error)) {
    return sendTooManyRequests(res);
  }

  if (error) {
    throw error;
  }

  return res.status(201).json({ message: 'Signup successful' });
}

export default withMethod('POST', withObjectBody(handleSignup));
