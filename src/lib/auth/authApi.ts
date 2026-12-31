import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
} from '@shared/captcha';
import {
  isRole,
  PASSWORD_POLICY_MESSAGE,
  SAME_PASSWORD_MESSAGE,
  type Role,
} from '@shared/validation';
import { isServiceUnavailableStatus } from '@/lib/api/apiFetch';
import { readMessage } from '@/lib/api/readMessage';
import useServiceStatusStore from '@/stores/serviceStatusStore';

export type CaptchaReason = 'captcha-failed' | 'captcha-unavailable';

// Login, signup and recover answer a captcha failure with a 400 or a 503 of
// their own, told apart from the other ones by the message. The body is read
// from a clone, so the caller can still read it.
async function readCaptchaReason(
  response: Response,
): Promise<CaptchaReason | null> {
  if (response.status !== 400 && response.status !== 503) {
    return null;
  }
  const message = await readMessage(response.clone());
  if (response.status === 400 && message === CAPTCHA_FAILED_MESSAGE) {
    return 'captcha-failed';
  }
  if (response.status === 503 && message === CAPTCHA_UNAVAILABLE_MESSAGE) {
    return 'captcha-unavailable';
  }
  return null;
}

// Plain fetch for every /api/auth/* call (a 401 here is not an expired
// session, so apiFetch does not fit). A 502, 503 or 504 flags the service as
// unavailable instead of throwing: the callers (mutateAsync in the session
// hooks) rely on always getting a result, and the page that replaces the app
// makes the "failed" message they show invisible. The 503 of the captcha is
// the exception: the form reports it and the user can try again.
async function fetchAuth(...args: Parameters<typeof fetch>) {
  const response = await fetch(...args);
  if (
    isServiceUnavailableStatus(response.status) &&
    (await readCaptchaReason(response)) !== 'captcha-unavailable'
  ) {
    useServiceStatusStore.getState().markUnavailable();
  }
  return response;
}

// Sends a JSON POST to the auth API. Resolves to null when no answer arrives
// (offline, DNS, CORS): the callers report that as a failure.
async function postJson(path: string, body: unknown): Promise<Response | null> {
  try {
    return await fetchAuth(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    // fetch rejects only on network errors (offline, DNS, CORS).
    return null;
  }
}

// The signed-in user as the page sees it: never a token, only identity and
// the names shown in the header.
export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface SignupInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  captchaToken: string;
}

// The API answers duplicate emails with the same generic 400 as other
// failures (anti-enumeration), so the UI cannot tell them apart: only the
// rate limit needs a different message.
export type SignupResult =
  | { ok: true }
  | { ok: false; reason: 'rate-limited' | 'failed' | CaptchaReason };

export async function signup(input: SignupInput): Promise<SignupResult> {
  const response = await postJson('/api/auth/signup', input);
  if (response?.ok) {
    return { ok: true };
  }
  const captchaReason = response && (await readCaptchaReason(response));
  if (captchaReason) {
    return { ok: false, reason: captchaReason };
  }
  if (response?.status === 429) {
    return { ok: false, reason: 'rate-limited' };
  }
  return { ok: false, reason: 'failed' };
}

// Unix time (seconds) when the access token stops being valid: it tells the
// page when to renew the session, the token itself never reaches it.
function parseExpiresAt(body: unknown) {
  // The cast only names the field to check: the body is unknown and the value
  // is validated right below.
  const expiresAt = (body as { expires_at?: unknown } | null)?.expires_at;
  return typeof expiresAt === 'number' ? expiresAt : null;
}

// Shape shared by the login and /me responses. The body is parsed as unknown
// and checked field by field: the server is trusted, but not blindly.
function parseSession(body: unknown) {
  const user = (body as { user?: Record<string, unknown> } | null)?.user;
  const expiresAt = parseExpiresAt(body);
  if (
    typeof user?.id !== 'string' ||
    typeof user.email !== 'string' ||
    typeof user.first_name !== 'string' ||
    typeof user.last_name !== 'string' ||
    !isRole(user.role) ||
    expiresAt === null
  ) {
    return null;
  }
  return {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
    },
    role: user.role,
    expiresAt,
  };
}

export interface LoginInput {
  email: string;
  password: string;
  captchaToken: string;
}

// 400 (wrong credentials) and 403 (blocked or unconfirmed account) share one
// reason on purpose: the UI must not reveal which emails exist or their state.
export type LoginResult =
  | {
      ok: true;
      user: SessionUser;
      role: Role;
      expiresAt: number;
    }
  | {
      ok: false;
      reason: 'invalid-credentials' | 'rate-limited' | 'failed' | CaptchaReason;
    };

// The session itself is an HttpOnly cookie set by the API: it never reaches
// this code. The browser stores it and sends it back on its own.
export async function login(input: LoginInput): Promise<LoginResult> {
  try {
    const response = await fetchAuth('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    // Before the 400 below: the captcha 400 is not about the credentials.
    const captchaReason = await readCaptchaReason(response);
    if (captchaReason) {
      return { ok: false, reason: captchaReason };
    }
    if (response.status === 400 || response.status === 403) {
      return { ok: false, reason: 'invalid-credentials' };
    }
    if (response.status === 429) {
      return { ok: false, reason: 'rate-limited' };
    }
    if (!response.ok) {
      return { ok: false, reason: 'failed' };
    }

    const session = parseSession(await response.json());
    return session ? { ok: true, ...session } : { ok: false, reason: 'failed' };
  } catch {
    // fetch rejects on network errors, json() on a malformed body.
    return { ok: false, reason: 'failed' };
  }
}

export type LogoutResult = { ok: true } | { ok: false; reason: 'failed' };

// 401 means the session was already over: for the user that is a successful
// logout. The API clears the session cookie itself, the client only has to
// drop its own state afterwards, whatever the outcome.
export async function logout(): Promise<LogoutResult> {
  try {
    // The API ignores the body but requires JSON: it is a CSRF defence.
    const response = await fetchAuth('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    return response.ok || response.status === 401
      ? { ok: true }
      : { ok: false, reason: 'failed' };
  } catch {
    // fetch rejects only on network errors (offline, DNS, CORS).
    return { ok: false, reason: 'failed' };
  }
}

// 401 and 403 (expired, revoked or blocked) all mean "no session": the user
// has to sign in. Anything else (network error, 5xx, malformed body) says
// nothing about the session, so it is reported apart and the UI can warn
// instead of silently logging the user out.
export type SessionResult =
  | {
      ok: true;
      user: SessionUser;
      role: Role;
      expiresAt: number;
    }
  | { ok: false; reason: 'no-session' | 'failed' };

// Reads the HttpOnly cookie through the API: the token never reaches this code.
export async function fetchSession(): Promise<SessionResult> {
  try {
    const response = await fetchAuth('/api/auth/me');

    if (response.status === 401 || response.status === 403) {
      return { ok: false, reason: 'no-session' };
    }
    if (!response.ok) {
      return { ok: false, reason: 'failed' };
    }

    const session = parseSession(await response.json());
    return session ? { ok: true, ...session } : { ok: false, reason: 'failed' };
  } catch {
    // fetch rejects on network errors, json() on a malformed body.
    return { ok: false, reason: 'failed' };
  }
}

// Same split as SessionResult: 401 and 403 (expired, revoked, blocked) mean the
// user has to sign in again, anything else says nothing about the session and
// the caller can try again later.
export type RefreshResult =
  | { ok: true; expiresAt: number }
  | { ok: false; reason: 'no-session' | 'failed' };

// The API reads the refresh cookie and rotates both cookies itself: this code
// only learns the new expiry.
export async function refreshSession(): Promise<RefreshResult> {
  try {
    // The API ignores the body but requires JSON: it is a CSRF defence.
    const response = await fetchAuth('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    if (response.status === 401 || response.status === 403) {
      return { ok: false, reason: 'no-session' };
    }
    if (!response.ok) {
      return { ok: false, reason: 'failed' };
    }

    const expiresAt = parseExpiresAt(await response.json());
    return expiresAt === null
      ? { ok: false, reason: 'failed' }
      : { ok: true, expiresAt };
  } catch {
    // fetch rejects on network errors, json() on a malformed body.
    return { ok: false, reason: 'failed' };
  }
}

export interface PasswordRecoveryInput {
  email: string;
  captchaToken: string;
}

export type PasswordRecoveryResult =
  | { ok: true }
  | { ok: false; reason: 'rate-limited' | 'failed' | CaptchaReason };

// The API answers the same whether or not the email is registered, so the UI
// has nothing to tell apart except the rate limit and the failures.
export async function requestPasswordReset(
  input: PasswordRecoveryInput,
): Promise<PasswordRecoveryResult> {
  const response = await postJson('/api/auth/recover', input);
  if (response?.ok) {
    return { ok: true };
  }
  const captchaReason = response && (await readCaptchaReason(response));
  if (captchaReason) {
    return { ok: false, reason: captchaReason };
  }
  if (response?.status === 429) {
    return { ok: false, reason: 'rate-limited' };
  }
  return { ok: false, reason: 'failed' };
}

export interface ResetPasswordInput {
  accessToken: string;
  refreshToken: string;
  password: string;
}

// 'invalid-link' covers every 400 about the tokens (expired, reused, tampered):
// the API uses one message for all of them, so the UI cannot tell them apart.
export type ResetPasswordResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'invalid-link'
        | 'weak-password'
        | 'same-password'
        | 'rate-limited'
        | 'failed';
    };

// The API tells the 400s apart only by their message: the two password
// messages are shared with the server, any other 400 is a link problem.
async function readBadRequestReason(
  response: Response,
): Promise<ResetPasswordResult> {
  const message = await readMessage(response);
  if (message === SAME_PASSWORD_MESSAGE) {
    return { ok: false, reason: 'same-password' };
  }
  if (message === PASSWORD_POLICY_MESSAGE) {
    return { ok: false, reason: 'weak-password' };
  }
  return { ok: false, reason: 'invalid-link' };
}

export async function resetPassword(
  input: ResetPasswordInput,
): Promise<ResetPasswordResult> {
  const response = await postJson('/api/auth/reset', input);
  if (!response) {
    return { ok: false, reason: 'failed' };
  }
  if (response.ok) {
    return { ok: true };
  }
  if (response.status === 400) {
    return readBadRequestReason(response);
  }
  if (response.status === 429) {
    return { ok: false, reason: 'rate-limited' };
  }
  // 403 (blocked) and 5xx have no message of their own for the user.
  return { ok: false, reason: 'failed' };
}
