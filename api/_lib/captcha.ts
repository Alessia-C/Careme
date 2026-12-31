import type { Request, Response } from 'express';
import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
} from '../../shared/captcha.js';
import { reportError } from './sentry.js';
import { isObject } from '../../shared/validation.js';

const SITEVERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// Short on purpose: the visitor waits for this call before Supabase is even
// reached, and a serverless function should not hang on a third party.
const SITEVERIFY_TIMEOUT_MS = 5000;

// Cloudflare's public dummy secrets ("1x", "2x" and "3x" followed by zeros)
// accept any token. Real secrets start with "0x".
const CLOUDFLARE_TEST_SECRET = /^[123]x0+AA$/;

export type CaptchaResult = 'ok' | 'invalid' | 'unavailable';

// On Vercel this header is set by the platform, so the client cannot replace
// it. Cloudflare only uses it as a hint, so a missing value is not an error.
function getRemoteIp(req: Request): string | undefined {
  const header = req.headers['x-vercel-forwarded-for'];
  return typeof header === 'string' ? header.trim() : undefined;
}

// Fail-closed: anything that is not a clear verdict from Cloudflare (network
// error, timeout, error status, missing secret, test secret in Production) is
// "unavailable", never "ok".
// "invalid" is only for a token Cloudflare itself rejected or that is missing.
export async function verifyCaptcha(
  req: Request,
  token: unknown,
): Promise<CaptchaResult> {
  if (typeof token !== 'string' || token === '') {
    return 'invalid';
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    await reportError(
      new Error('TURNSTILE_SECRET_KEY is not set'),
      'captcha-verification',
    );
    return 'unavailable';
  }
  // A test secret in Production would silently turn the captcha off, so it is
  // treated as a missing secret: the forms stop working and Sentry is told.
  if (
    process.env.VERCEL_ENV === 'production' &&
    CLOUDFLARE_TEST_SECRET.test(secret)
  ) {
    await reportError(
      new Error('TURNSTILE_SECRET_KEY is a Cloudflare test secret'),
      'captcha-verification',
    );
    return 'unavailable';
  }

  const form = new URLSearchParams({ secret, response: token });
  const remoteIp = getRemoteIp(req);
  if (remoteIp) {
    form.set('remoteip', remoteIp);
  }

  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Turnstile siteverify answered ${response.status}`);
    }
    const verdict: unknown = await response.json();
    if (!isObject(verdict) || typeof verdict.success !== 'boolean') {
      throw new Error('Turnstile siteverify answered with an unexpected body');
    }
    return verdict.success ? 'ok' : 'invalid';
  } catch (error) {
    await reportError(error, 'captcha-verification');
    return 'unavailable';
  }
}

// For the routes: answers 400 or 503 itself and returns false, so the route
// stops before Supabase is called. The 400 is the same for a missing, expired
// or rejected token and says nothing about which emails are registered.
export async function requireCaptcha(
  req: Request,
  res: Response,
  token: unknown,
): Promise<boolean> {
  const result = await verifyCaptcha(req, token);
  if (result === 'ok') {
    return true;
  }
  if (result === 'unavailable') {
    res.status(503).json({ message: CAPTCHA_UNAVAILABLE_MESSAGE });
  } else {
    res.status(400).json({ message: CAPTCHA_FAILED_MESSAGE });
  }
  return false;
}
