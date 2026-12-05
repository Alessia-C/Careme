import type { QueryClient } from '@tanstack/react-query';
import { apiFetch, UnauthorizedError } from './apiFetch';
import {
  ACCOUNT_BLOCKED_MESSAGE,
  isObject,
  SAME_PASSWORD_MESSAGE,
} from '../../shared/validation';

// The profile of the logged-in user: one query, nothing is keyed by id because
// the account is always the one of the session.
export const ACCOUNT_QUERY_KEY = ['account'] as const;

export interface Account {
  firstName: string;
  lastName: string;
  email: string;
}

// What the user can change on the profile: the API accepts only the two names.
export interface AccountInput {
  firstName: string;
  lastName: string;
}

export interface PasswordInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

type ApiFailure = { ok: false; reason: 'rate-limited' | 'failed' };

// The 400s of the password endpoint that get their own message: the other ones
// are already prevented by the validation of the form. The API sends no error
// code, so the text is what tells them apart (the same-password one is shared
// with it, see shared/validation.ts).
export const WRONG_PASSWORD_MESSAGE = 'Current password is incorrect';

// Network errors become a failure the form can show. A 401 is not one of
// them: apiFetch throws UnauthorizedError and it is left to propagate, so the
// QueryCache / MutationCache send the user back to /login (see queryClient.ts).
async function request(path: string, init?: RequestInit) {
  try {
    return await apiFetch(path, init);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      throw error;
    }
    return null;
  }
}

function toFailure(response: Response | null): ApiFailure {
  return {
    ok: false,
    reason: response?.status === 429 ? 'rate-limited' : 'failed',
  };
}

// A 403 means the account was blocked after the session started: retrying
// cannot help, so it ends the session like a 401, as deleteProduct does.
function throwIfBlocked(response: Response | null) {
  if (response?.status === 403) {
    throw new UnauthorizedError();
  }
}

const isAccountBody = (
  body: unknown,
): body is {
  account: { first_name: string; last_name: string; email: string };
} =>
  isObject(body) &&
  isObject(body.account) &&
  typeof body.account.first_name === 'string' &&
  typeof body.account.last_name === 'string' &&
  typeof body.account.email === 'string';

// A body that is not an account (an HTML fallback, a missing field) is a
// failure for the user, not a reason to crash the render.
async function readAccount(response: Response): Promise<Account | null> {
  const body: unknown = await response.json().catch(() => null);
  return isAccountBody(body)
    ? {
        firstName: body.account.first_name,
        lastName: body.account.last_name,
        email: body.account.email,
      }
    : null;
}

export type GetAccountResult = { ok: true; account: Account } | ApiFailure;

export async function getAccount(): Promise<GetAccountResult> {
  const response = await request('/api/account');
  throwIfBlocked(response);
  if (!response?.ok) {
    return toFailure(response);
  }

  const account = await readAccount(response);
  return account ? { ok: true, account } : { ok: false, reason: 'failed' };
}

export type UpdateAccountResult = { ok: true; account: Account } | ApiFailure;

// Sends only the two names: the API refuses any other field.
export async function updateAccount({
  firstName,
  lastName,
}: AccountInput): Promise<UpdateAccountResult> {
  const response = await request('/api/account', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ first_name: firstName, last_name: lastName }),
  });
  throwIfBlocked(response);
  if (!response?.ok) {
    return toFailure(response);
  }

  const account = await readAccount(response);
  return account ? { ok: true, account } : { ok: false, reason: 'failed' };
}

// The PUT answers with the whole account, so it is written in the cache
// instead of asked again.
export function cacheUpdatedAccount(
  queryClient: QueryClient,
  account: Account,
) {
  // A request for the account still on its way would bring the old names after
  // these are written. The cancel takes effect right away.
  void queryClient.cancelQueries({ queryKey: ACCOUNT_QUERY_KEY });
  queryClient.setQueryData(ACCOUNT_QUERY_KEY, account);
}

export type ChangePasswordResult =
  | { ok: true; expiresAt: number }
  | { ok: false; reason: 'wrong-password' | 'same-password' | 'invalid' }
  | ApiFailure;

// The passwords are sent as they are: never trimmed, spaces are part of them.
export async function changePassword({
  currentPassword,
  newPassword,
  confirmPassword,
}: PasswordInput): Promise<ChangePasswordResult> {
  const response = await request('/api/account/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: confirmPassword,
    }),
  });
  throwIfBlocked(response);

  if (response?.status === 400) {
    const body: unknown = await response.json().catch(() => null);
    const message = isObject(body) ? body.message : null;
    if (message === WRONG_PASSWORD_MESSAGE) {
      return { ok: false, reason: 'wrong-password' };
    }
    if (message === SAME_PASSWORD_MESSAGE) {
      return { ok: false, reason: 'same-password' };
    }
    return { ok: false, reason: 'invalid' };
  }
  if (!response?.ok) {
    return toFailure(response);
  }

  // The new cookies are already set; the caller needs the new expiry to keep
  // the session timer right.
  const body: unknown = await response.json().catch(() => null);
  return isObject(body) && typeof body.expires_at === 'number'
    ? { ok: true, expiresAt: body.expires_at }
    : { ok: false, reason: 'failed' };
}

export type DeleteAccountResult = { ok: true } | ApiFailure;

// Unlike the other calls, not every 403 ends the session: the API also uses it
// to refuse the deletion itself (an admin, a role changed in the meantime).
async function isBlockedResponse(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  return isObject(body) && body.message === ACCOUNT_BLOCKED_MESSAGE;
}

// Only a 204 means deleted: any other answer, an HTML fallback included, leaves
// the user where they are.
export async function deleteAccount(): Promise<DeleteAccountResult> {
  const response = await request('/api/account', { method: 'DELETE' });
  if (response?.status === 403 && (await isBlockedResponse(response))) {
    throw new UnauthorizedError();
  }
  return response?.status === 204 ? { ok: true } : toFailure(response);
}
