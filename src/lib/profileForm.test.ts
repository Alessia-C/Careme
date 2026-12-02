import { describe, expect, it } from 'vitest';
import {
  accountToFormValues,
  PASSWORD_FORM_RULES,
  PROFILE_FORM_RULES,
  toAccountInput,
  toPasswordInput,
} from './profileForm';

const NO_VALUES = { firstName: '', lastName: '' };

describe('PROFILE_FORM_RULES', () => {
  it.each(['firstName', 'lastName'] as const)('accepts a normal %s', (name) => {
    expect(PROFILE_FORM_RULES[name].validate('Jane', NO_VALUES)).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['with a NUL character', 'Ja\u0000ne'],
    ['over 50 characters', 'a'.repeat(51)],
  ])('refuses a name %s', (_label, value) => {
    expect(PROFILE_FORM_RULES.firstName.validate(value, NO_VALUES)).toBe(false);
    expect(PROFILE_FORM_RULES.lastName.validate(value, NO_VALUES)).toBe(false);
  });

  it('accepts a name of 50 characters, ignoring the spaces around it', () => {
    expect(
      PROFILE_FORM_RULES.firstName.validate(` ${'a'.repeat(50)} `, NO_VALUES),
    ).toBe(true);
  });

  it('explains each field in its own words', () => {
    expect(PROFILE_FORM_RULES.firstName.error).toMatch(/^First name/);
    expect(PROFILE_FORM_RULES.lastName.error).toMatch(/^Last name/);
  });
});

describe('profile values', () => {
  const account = {
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane@example.com',
  };

  it('fills the form with the names, never the email', () => {
    expect(accountToFormValues(account)).toEqual({
      firstName: 'Jane',
      lastName: 'Doe',
    });
  });

  it('sends only the two names', () => {
    expect(toAccountInput({ firstName: 'Jane', lastName: 'Doe' })).toEqual({
      firstName: 'Jane',
      lastName: 'Doe',
    });
  });
});

describe('PASSWORD_FORM_RULES', () => {
  const values = {
    currentPassword: 'old',
    newPassword: 'NewPass1!',
    confirmPassword: 'NewPass1!',
  };

  it('requires the current password but not the policy on it', () => {
    expect(PASSWORD_FORM_RULES.currentPassword.validate('', values)).toBe(
      false,
    );
    expect(PASSWORD_FORM_RULES.currentPassword.validate('old', values)).toBe(
      true,
    );
  });

  it('holds the new password to the shared policy', () => {
    expect(PASSWORD_FORM_RULES.newPassword.validate('NewPass1!', values)).toBe(
      true,
    );
    expect(PASSWORD_FORM_RULES.newPassword.validate('short', values)).toBe(
      false,
    );
    expect(
      PASSWORD_FORM_RULES.newPassword.validate('nouppercase1!', values),
    ).toBe(false);
  });

  it('refuses a new password equal to the current one', () => {
    const same = { ...values, currentPassword: 'NewPass1!' };
    expect(PASSWORD_FORM_RULES.newPassword.validate('NewPass1!', same)).toBe(
      false,
    );
    expect(PASSWORD_FORM_RULES.newPassword.validate('NewPass1?', same)).toBe(
      true,
    );
  });

  it('requires the confirmation to match the new password', () => {
    expect(
      PASSWORD_FORM_RULES.confirmPassword.validate('NewPass1!', values),
    ).toBe(true);
    expect(
      PASSWORD_FORM_RULES.confirmPassword.validate('NewPass1?', values),
    ).toBe(false);
  });

  it('passes the passwords on without trimming them', () => {
    expect(
      toPasswordInput({
        currentPassword: ' old ',
        newPassword: ' New Pass1! ',
        confirmPassword: ' New Pass1! ',
      }),
    ).toEqual({
      currentPassword: ' old ',
      newPassword: ' New Pass1! ',
      confirmPassword: ' New Pass1! ',
    });
  });
});
