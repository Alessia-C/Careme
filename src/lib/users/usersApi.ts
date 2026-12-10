import { UnauthorizedError } from '@/lib/api/apiFetch';
import { request, toFailure, type ApiFailure } from '@/lib/api/apiRequest';
import {
  isObject,
  isRole,
  isUserStatus,
  type Role,
  type UserStatus,
} from '@shared/validation';

// Prefix of the users list queries, one per page size.
export const USERS_LIST_QUERY_KEY = ['users', 'list'] as const;

export interface UserListItem {
  id: string;
  // "" when the profile has no name.
  first_name: string;
  last_name: string;
  email: string;
  role: Role;
  status: UserStatus;
}

export interface ListUsersParams {
  offset: number;
  limit: number;
}

export type ListUsersResult =
  { ok: true; users: UserListItem[]; total: number } | ApiFailure;

const isUserListItem = (item: unknown): item is UserListItem =>
  isObject(item) &&
  typeof item.id === 'string' &&
  typeof item.first_name === 'string' &&
  typeof item.last_name === 'string' &&
  typeof item.email === 'string' &&
  isRole(item.role) &&
  isUserStatus(item.status);

const isUserListPage = (
  body: unknown,
): body is { users: UserListItem[]; total: number } =>
  isObject(body) &&
  Array.isArray(body.users) &&
  body.users.every(isUserListItem) &&
  typeof body.total === 'number';

export async function listUsers({
  offset,
  limit,
}: ListUsersParams): Promise<ListUsersResult> {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  });

  const response = await request(`/api/users?${params}`);
  // A 403 means the account is blocked or is no longer an admin: retrying
  // cannot help, so it ends the session like a 401 (the QueryCache sends the
  // user to /login).
  if (response?.status === 403) {
    throw new UnauthorizedError();
  }
  if (!response?.ok) {
    return toFailure(response);
  }

  // A body that is not a page (an HTML fallback, a user without its fields) is
  // a failure for the user, not a reason to crash the render.
  const body: unknown = await response.json().catch(() => null);
  return isUserListPage(body)
    ? { ok: true, users: body.users, total: body.total }
    : { ok: false, reason: 'failed' };
}

export interface UserInput {
  first_name: string;
  last_name: string;
  email: string;
  role: Role;
  status: UserStatus;
}

// `duplicate-email`: the 409 of an email that already has an account. Only an
// admin reaches it, and an admin already sees every email in the list, so it
// reveals nothing new (unlike signup, which hides it on purpose).
export type CreateUserFailure =
  ApiFailure | { ok: false; reason: 'duplicate-email' };

export type CreateUserResult =
  // false for a blocked user (no email is sent) or when the email failed.
  { ok: true; recoveryEmailSent: boolean } | CreateUserFailure;

export async function createUser(input: UserInput): Promise<CreateUserResult> {
  const response = await request('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  // Like the list: a 403 means the account is blocked or no longer an admin.
  if (response?.status === 403) {
    throw new UnauthorizedError();
  }
  if (response?.status === 409) {
    return { ok: false, reason: 'duplicate-email' };
  }
  if (!response?.ok) {
    return toFailure(response);
  }

  // The account exists whatever the body says: an unreadable body must not
  // look like a failure, or a retry would meet its own 409.
  const body: unknown = await response.json().catch(() => null);
  return {
    ok: true,
    recoveryEmailSent: isObject(body) && body.recoveryEmailSent === true,
  };
}
