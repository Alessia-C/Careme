import type { Request, Response } from 'express';
import { requireCaptcha } from '../../_lib/captcha.js';
import {
  sendTooManyRequests,
  withMethod,
  withObjectBody,
} from '../../_lib/http.js';
import { createAnonClient, isRateLimitError } from '../../_lib/supabase.js';
import { parseProfileNames } from '../../_lib/validation.js';
import {
  PASSWORD_POLICY_MESSAGE,
  normalizeEmail,
  validateEmail,
  validatePassword,
} from '../../../shared/validation.js';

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

  const supabase = createAnonClient();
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
    return res.status(400).json({ message: 'Unable to complete signup' });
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
