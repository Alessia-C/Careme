import { describe, expect, it } from 'vitest';
import { isAccountLimitError, sendAccountLimitReached } from './accounts.js';
import { makeRes } from './test-helpers.js';

describe('isAccountLimitError', () => {
  it.each([
    ['saving (signup)', 'Database error saving new user'],
    ['creating (admin)', 'Database error creating new user'],
  ])(
    'should return true for the generic Auth error when %s',
    (_label, message) => {
      expect(
        isAccountLimitError({
          code: 'unexpected_failure',
          message,
        }),
      ).toBe(true);
    },
  );

  it.each([
    ['null', null],
    ['an error without a code', { message: 'Database error saving new user' }],
    ['another code', { code: 'email_exists', message: 'Database error' }],
    [
      'an unexpected failure that is not a database error',
      { code: 'unexpected_failure', message: 'Timeout' },
    ],
  ])('should return false for %s', (_label, error) => {
    expect(isAccountLimitError(error)).toBe(false);
  });
});

describe('sendAccountLimitReached', () => {
  it('should answer 409 with the limit message', () => {
    const { res, asExpress } = makeRes();

    sendAccountLimitReached(asExpress);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Account limit reached (max 1000)',
    });
  });
});
