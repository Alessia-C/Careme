import { describe, expect, it } from 'vitest';
import {
  getUserCreatedNotice,
  toUserInput,
  USER_FORM_RULES,
  type UserFormValues,
} from './userForm';

const values: UserFormValues = {
  firstName: '  Anna ',
  lastName: 'Rossi',
  email: '  Anna@Example.com ',
  role: 'admin',
  status: 'blocked',
};

describe('USER_FORM_RULES', () => {
  it('requires a name of at most 50 characters', () => {
    for (const name of ['firstName', 'lastName'] as const) {
      const { validate } = USER_FORM_RULES[name];
      expect(validate('Anna', values)).toBe(true);
      expect(validate('   ', values)).toBe(false);
      expect(validate('a'.repeat(51), values)).toBe(false);
    }
  });

  it('requires a valid email', () => {
    const { validate } = USER_FORM_RULES.email;
    expect(validate('anna@example.com', values)).toBe(true);
    expect(validate('anna@', values)).toBe(false);
    expect(validate('', values)).toBe(false);
  });

  it('accepts only the known roles and statuses', () => {
    expect(USER_FORM_RULES.role.validate('admin', values)).toBe(true);
    expect(USER_FORM_RULES.role.validate('owner', values)).toBe(false);
    expect(USER_FORM_RULES.status.validate('blocked', values)).toBe(true);
    expect(USER_FORM_RULES.status.validate('pending', values)).toBe(false);
  });
});

describe('toUserInput', () => {
  it('trims the names and normalizes the email, like the API does', () => {
    expect(toUserInput(values)).toEqual({
      first_name: 'Anna',
      last_name: 'Rossi',
      email: 'anna@example.com',
      role: 'admin',
      status: 'blocked',
    });
  });

  it('returns null for a role or status that is not valid', () => {
    expect(toUserInput({ ...values, role: '' })).toBeNull();
    expect(toUserInput({ ...values, status: '' })).toBeNull();
  });
});

describe('getUserCreatedNotice', () => {
  it('says the email was sent to an active user', () => {
    expect(getUserCreatedNotice('active', true)).toMatchObject({
      status: 'success',
      description: 'An email to set the password was sent.',
    });
  });

  it('warns when the email of an active user was not sent', () => {
    const notice = getUserCreatedNotice('active', false);
    expect(notice.status).toBe('info');
    expect(notice.description).toContain('Forgot password?');
  });

  it('does not mention the email for a blocked user', () => {
    expect(getUserCreatedNotice('blocked', false)).toEqual({
      status: 'success',
      title: 'User created successfully',
    });
  });
});
