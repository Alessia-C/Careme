import type { FieldRule } from '@/hooks/useForm/useForm';
import { isName } from '@/lib/account/profileForm';
import {
  isRole,
  isUserStatus,
  normalizeEmail,
  profileNameError,
  validateEmail,
} from '@shared/validation';
import type { User, UserChanges, UserInput } from './usersApi';

export type UserFieldName =
  'firstName' | 'lastName' | 'email' | 'role' | 'status';

export type UserFormValues = Record<UserFieldName, string>;

// The same rules as the API (api/users/_routes/create.ts): the server stays
// the one that decides, these only save the admin a round trip. None of them
// reads the other fields, so the add form and the edit form (which has fewer
// fields) can share them.
const FIRST_NAME_RULE = {
  validate: isName,
  error: profileNameError('First name'),
};
const LAST_NAME_RULE = {
  validate: isName,
  error: profileNameError('Last name'),
};
const STATUS_RULE = { validate: isUserStatus };

export const USER_FORM_RULES: Record<
  UserFieldName,
  FieldRule<UserFieldName>
> = {
  firstName: FIRST_NAME_RULE,
  lastName: LAST_NAME_RULE,
  email: { validate: validateEmail, error: 'Enter a valid email address' },
  role: { validate: isRole },
  status: STATUS_RULE,
};

// What an admin can change of a user, the fields the API accepts.
export type UserEditFieldName = 'firstName' | 'lastName' | 'status';

export const USER_EDIT_FORM_RULES: Record<
  UserEditFieldName,
  FieldRule<UserEditFieldName>
> = {
  firstName: FIRST_NAME_RULE,
  lastName: LAST_NAME_RULE,
  status: STATUS_RULE,
};

// What the selects start with: the safest account an admin can create.
export const USER_FORM_DEFAULTS: Partial<UserFormValues> = {
  role: 'user',
  status: 'active',
};

// The selects only offer valid values and the form requires them, so this only
// narrows the types for the API.
export function toUserInput(values: UserFormValues): UserInput | null {
  const { role, status } = values;
  if (!isRole(role) || !isUserStatus(status)) {
    return null;
  }
  return {
    first_name: values.firstName.trim(),
    last_name: values.lastName.trim(),
    email: normalizeEmail(values.email),
    role,
    status,
  };
}

export interface UserCreatedNotice {
  status: 'success' | 'info';
  title: string;
  description?: string;
}

// What the admin is told after creating an account. A user that is not blocked
// gets the password email, so the admin must know when it did not go out.
export function getUserCreatedNotice(
  // The value of the status field: only 'blocked' changes the message.
  status: string,
  recoveryEmailSent: boolean,
): UserCreatedNotice {
  const title = 'User created successfully';
  if (status === 'blocked') {
    return { status: 'success', title };
  }
  if (recoveryEmailSent) {
    return {
      status: 'success',
      title,
      description: 'An email to set the password was sent.',
    };
  }
  return {
    status: 'info',
    title,
    description:
      'The email to set the password could not be sent. The user can ask for a new link with “Forgot password?”.',
  };
}

// A profile without a name has empty texts: the fields start empty.
export const userToFormValues = (
  user: User,
): Record<UserEditFieldName, string> => ({
  firstName: user.first_name,
  lastName: user.last_name,
  status: user.status,
});

// The select only offers valid values and the form requires it, so this only
// narrows the type for the API.
export function toUserChanges(
  values: Record<UserEditFieldName, string>,
): UserChanges | null {
  const { status } = values;
  if (!isUserStatus(status)) {
    return null;
  }
  return {
    first_name: values.firstName.trim(),
    last_name: values.lastName.trim(),
    status,
  };
}
