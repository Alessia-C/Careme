import {
  PROFILE_NAME_MAX_LENGTH,
  profileNameError,
  readText,
} from '../../shared/validation.js';

// Result of validating the input of an endpoint: the values to use, or the
// message for the first invalid field.
export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

export const invalid = (message: string): Parsed<never> => ({
  ok: false,
  message,
});

export type ProfileNames = { firstName: string; lastName: string };

// The two names of a profile, trimmed. The callers pass the values, because the
// body fields are not named the same way in every endpoint.
export function parseProfileNames(
  firstValue: unknown,
  lastValue: unknown,
): Parsed<ProfileNames> {
  const firstName = readText(firstValue, PROFILE_NAME_MAX_LENGTH);
  if (firstName === undefined) {
    return invalid(profileNameError('First name'));
  }
  const lastName = readText(lastValue, PROFILE_NAME_MAX_LENGTH);
  if (lastName === undefined) {
    return invalid(profileNameError('Last name'));
  }
  return { ok: true, value: { firstName, lastName } };
}

// For the endpoints that refuse an unknown field instead of ignoring it.
export function hasFieldOutside(
  body: Record<string, unknown>,
  allowed: string[],
): boolean {
  return Object.keys(body).some((field) => !allowed.includes(field));
}
