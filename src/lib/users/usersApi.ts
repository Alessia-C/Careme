import type { QueryClient } from '@tanstack/react-query';
import { UnauthorizedError } from '@/lib/api/apiFetch';
import { request, toFailure, type ApiFailure } from '@/lib/api/apiRequest';
import {
  ADMIN_DELETE_MESSAGE,
  OWN_ACCOUNT_BLOCK_MESSAGE,
  OWN_ACCOUNT_DELETE_MESSAGE,
} from '@shared/users';
import {
  isObject,
  isRole,
  isUserStatus,
  type Role,
  type UserStatus,
} from '@shared/validation';

// Prefix of the users list queries, one per page size and search.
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
  // Already trimmed. Empty or missing means no search.
  search?: string;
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
  search = '',
}: ListUsersParams): Promise<ListUsersResult> {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  });
  if (search !== '') {
    params.set('search', search);
  }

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

// Key of the detail of one user.
export const userDetailKey = (id: string | null) =>
  ['users', 'detail', id] as const;

// The detail has the same fields as a row of the list.
export type User = UserListItem;

export type GetUserResult =
  { ok: true; user: User } | { ok: false; reason: 'not-found' } | ApiFailure;

export async function getUser(id: string): Promise<GetUserResult> {
  const response = await request(`/api/users/${encodeURIComponent(id)}`);
  // Like the list: a 403 means the account is blocked or no longer an admin.
  if (response?.status === 403) {
    throw new UnauthorizedError();
  }
  if (response?.status === 404) {
    return { ok: false, reason: 'not-found' };
  }
  if (!response?.ok) {
    return toFailure(response);
  }

  const body: unknown = await response.json().catch(() => null);
  return isObject(body) && isUserListItem(body.user)
    ? { ok: true, user: body.user }
    : { ok: false, reason: 'failed' };
}

// What an admin can change of a user: the API accepts only these three.
export interface UserChanges {
  first_name: string;
  last_name: string;
  status: UserStatus;
}

// The PUT answers without the email, which it cannot change.
export type UpdatedUser = Omit<User, 'email'>;

// `own-account`: the admin tried to block their own account.
export type UpdateUserFailure =
  ApiFailure | { ok: false; reason: 'not-found' | 'own-account' };

export type UpdateUserResult =
  { ok: true; user: UpdatedUser } | UpdateUserFailure;

const isUpdatedUser = (item: unknown): item is UpdatedUser =>
  isObject(item) &&
  typeof item.id === 'string' &&
  typeof item.first_name === 'string' &&
  typeof item.last_name === 'string' &&
  isRole(item.role) &&
  isUserStatus(item.status);

// Every 403 but the one with the message of the own-account block means the
// session of the admin is over.
export async function updateUser(
  id: string,
  changes: UserChanges,
): Promise<UpdateUserResult> {
  const response = await request(`/api/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
  });
  if (response?.status === 403) {
    const body: unknown = await response.json().catch(() => null);
    if (isObject(body) && body.message === OWN_ACCOUNT_BLOCK_MESSAGE) {
      return { ok: false, reason: 'own-account' };
    }
    throw new UnauthorizedError();
  }
  if (response?.status === 404) {
    return { ok: false, reason: 'not-found' };
  }
  if (!response?.ok) {
    return toFailure(response);
  }

  const body: unknown = await response.json().catch(() => null);
  return isObject(body) && isUpdatedUser(body.user)
    ? { ok: true, user: body.user }
    : { ok: false, reason: 'failed' };
}

// The PUT answers with the user (without the email, which does not change), so
// its detail is written in the cache instead of asked again; only the list,
// which shows the names and the status, is.
export function cacheUpdatedUser(
  queryClient: QueryClient,
  updated: UpdatedUser,
  email: string,
) {
  const detailKey = userDetailKey(updated.id);
  // A request for the detail still on its way would bring the old user after
  // this one is written. The cancel takes effect right away.
  void queryClient.cancelQueries({ queryKey: detailKey });
  queryClient.setQueryData<User>(detailKey, { ...updated, email });
  void queryClient.invalidateQueries({ queryKey: USERS_LIST_QUERY_KEY });
}

// `not-allowed`: the API refuses the target (an admin, or the own account).
// The list does not offer those, so it is only a race or a stale page.
export type DeleteUserResult =
  ApiFailure | { ok: true } | { ok: false; reason: 'not-allowed' };

const DELETE_TARGET_MESSAGES: unknown[] = [
  ADMIN_DELETE_MESSAGE,
  OWN_ACCOUNT_DELETE_MESSAGE,
];

// Every 403 but the ones about the target means the session of the admin is
// over.
export async function deleteUser(id: string): Promise<DeleteUserResult> {
  const response = await request(`/api/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (response?.status === 403) {
    const body: unknown = await response.json().catch(() => null);
    if (isObject(body) && DELETE_TARGET_MESSAGES.includes(body.message)) {
      return { ok: false, reason: 'not-allowed' };
    }
    throw new UnauthorizedError();
  }
  // A 404 is a success for the user: the account is already gone (deleted by
  // another admin), and either way it is not in the list.
  return response?.ok || response?.status === 404
    ? { ok: true }
    : toFailure(response);
}
