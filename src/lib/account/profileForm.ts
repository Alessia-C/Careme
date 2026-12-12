import type { FieldRule } from '@/hooks/useForm/useForm';
import {
  PROFILE_NAME_MAX_LENGTH,
  profileNameError,
  readText,
  validatePassword,
} from '@shared/validation';
import type { Account, AccountInput, PasswordInput } from './accountApi';

// The confirmations of the profile drawer: shown in a box and said by a live
// region, so both use the same text.
export const PROFILE_UPDATED_MESSAGE = 'Profile updated successfully';
export const PASSWORD_CHANGED_MESSAGE = 'Password updated successfully';

export type ProfileFieldName = 'firstName' | 'lastName';

// The same rule as the API (readText in shared/validation.ts): the server
// stays the one that decides, this only saves the user a round trip.
export const isName = (value: string) =>
  readText(value, PROFILE_NAME_MAX_LENGTH) !== undefined;

export const PROFILE_FORM_RULES: Record<
  ProfileFieldName,
  FieldRule<ProfileFieldName>
> = {
  firstName: { validate: isName, error: profileNameError('First name') },
  lastName: { validate: isName, error: profileNameError('Last name') },
};

export const accountToFormValues = ({
  firstName,
  lastName,
}: Account): Record<ProfileFieldName, string> => ({ firstName, lastName });

export const toAccountInput = (
  values: Record<ProfileFieldName, string>,
): AccountInput => ({
  firstName: values.firstName,
  lastName: values.lastName,
});

export type PasswordFieldName =
  'currentPassword' | 'newPassword' | 'confirmPassword';

export const PASSWORD_FORM_RULES: Record<
  PasswordFieldName,
  FieldRule<PasswordFieldName>
> = {
  // Not held to the policy: it may be older than the policy itself.
  currentPassword: {
    validate: (value) => value !== '',
    error: 'Current password is required',
  },
  // No message: the policy checklist of the field explains what is missing, and
  // the same-password case has its own (see usePasswordEditor).
  newPassword: {
    validate: (value, values) =>
      validatePassword(value) && value !== values.currentPassword,
  },
  // No message: PasswordFields shows its own mismatch text.
  confirmPassword: {
    validate: (value, values) => value === values.newPassword,
  },
};

// The passwords are passed as they are: never trimmed.
export const toPasswordInput = (
  values: Record<PasswordFieldName, string>,
): PasswordInput => ({
  currentPassword: values.currentPassword,
  newPassword: values.newPassword,
  confirmPassword: values.confirmPassword,
});
