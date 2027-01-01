import type { Request, Response } from 'express';
import { requireCaptcha } from '../../_lib/captcha.js';
import {
  sendTooManyRequests,
  withMethod,
  withObjectBody,
} from '../../_lib/http.js';
import { getResetPageUrl } from '../../_lib/reset-page.js';
import {
  getForwardedIp,
  logSecurityEvent,
} from '../../_lib/security-events.js';
import { createAuthClient, isRateLimitError } from '../../_lib/supabase.js';
import { normalizeEmail, validateEmail } from '../../../shared/validation.js';

async function handleRecover(
  req: Request,
  res: Response,
  body: Record<string, unknown>,
) {
  const { email } = body;

  // The format is the only thing that can be rejected: it says nothing about
  // which emails are registered.
  if (typeof email !== 'string' || !validateEmail(email)) {
    return res.status(400).json({ message: 'Invalid email' });
  }
  if (!(await requireCaptcha(req, res, body.captchaToken))) {
    return;
  }

  const supabase = createAuthClient(getForwardedIp(req));
  const { error } = await supabase.auth.resetPasswordForEmail(
    normalizeEmail(email),
    { redirectTo: getResetPageUrl() },
  );

  // The limit is project-wide, so it does not depend on the email either.
  if (isRateLimitError(error)) {
    return sendTooManyRequests(res);
  }
  // Supabase answers success for an unknown email too, so any error here is a
  // real fault and not a hint about the address.
  if (error) {
    throw error;
  }

  // Logged for every valid request and without a user, whether or not the
  // email is registered (no enumeration).
  await logSecurityEvent(req, 'password_reset_requested');

  // Same response whether or not the email is registered (no enumeration).
  return res.status(200).json({
    message:
      'If the email is registered, you will receive a link to reset your password',
  });
}

export default withMethod('POST', withObjectBody(handleRecover));
