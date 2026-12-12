// Shared with the frontend password checklist, so both sides enforce the same rules.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 20;
export const PASSWORD_UPPERCASE_REGEX = /[A-Z]/;
export const PASSWORD_LOWERCASE_REGEX = /[a-z]/;
export const PASSWORD_NUMBER_REGEX = /[0-9]/;
export const PASSWORD_SPECIAL_CHAR_REGEX = /[!@#$%^&*(),.?":{}|<>]/;

// The message the API sends when validatePassword refuses a password.
export const PASSWORD_POLICY_MESSAGE = `Invalid password: use ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters with an uppercase letter, a lowercase letter, a number and a special character`;

// The message of the 403 for a blocked account: the frontend tells it apart from
// the other 403s by this text.
export const ACCOUNT_BLOCKED_MESSAGE = 'Account blocked';

export const SAME_PASSWORD_MESSAGE =
  'The new password must be different from the current one';

export const validatePassword = (password: string): boolean => {
  const isValidLength =
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH;
  const hasUpperCase = PASSWORD_UPPERCASE_REGEX.test(password);
  const hasLowerCase = PASSWORD_LOWERCASE_REGEX.test(password);
  const hasNumber = PASSWORD_NUMBER_REGEX.test(password);
  const hasSpecialChar = PASSWORD_SPECIAL_CHAR_REGEX.test(password);

  const isValid =
    isValidLength &&
    hasUpperCase &&
    hasLowerCase &&
    hasNumber &&
    hasSpecialChar;
  return isValid;
};

export const validateInput = (input: string): boolean => {
  const isNonEmpty = input.trim().length > 0;
  return isNonEmpty;
};

// Postgres text cannot hold a NUL character: it would fail at the query and
// become a 500 reported to Sentry, so it is rejected up front with a 400.
export const hasNulCharacter = (value: string): boolean =>
  value.includes('\u0000');

// Returns the trimmed value, or undefined when it is not a non-empty string
// within the limit.
export function readText(
  value: unknown,
  maxLength: number,
): string | undefined {
  if (
    typeof value !== 'string' ||
    !validateInput(value) ||
    hasNulCharacter(value)
  ) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length <= maxLength ? trimmed : undefined;
}

// Mirrored by the check constraints on profiles.first_name and last_name.
// String length counts UTF-16 units, so an emoji weighs two here and one in the
// database: the API is the stricter of the two.
export const PROFILE_NAME_MAX_LENGTH = 50;

export const profileNameError = (label: 'First name' | 'Last name'): string =>
  `${label} is required (max ${PROFILE_NAME_MAX_LENGTH} characters)`;

export const normalizeEmail = (email: string): string =>
  email.trim().toLowerCase();

export const validateEmail = (email: string): boolean => {
  const normalizedEmail = normalizeEmail(email);
  if (!validateInput(normalizedEmail)) {
    return false;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(normalizedEmail);
};

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export type Role = 'user' | 'admin';

// The DB check constraint is the source of truth, but the value read at
// runtime is still an untyped string: validate it before trusting the type.
export const isRole = (value: unknown): value is Role =>
  value === 'user' || value === 'admin';

export type UserStatus = 'active' | 'blocked';

// Mirrored by the check constraint on profiles.status.
export const isUserStatus = (value: unknown): value is UserStatus =>
  value === 'active' || value === 'blocked';
