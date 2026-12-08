import { describe, expect, it } from 'vitest';
import { hasFieldOutside, parseProfileNames } from './validation.js';

describe('parseProfileNames', () => {
  it('should return both names trimmed', () => {
    expect(parseProfileNames(' Anna ', ' Rossi ')).toEqual({
      ok: true,
      value: { firstName: 'Anna', lastName: 'Rossi' },
    });
  });

  it.each([
    ['First name', '', 'Rossi'],
    ['Last name', 'Anna', undefined],
    ['First name', 'a'.repeat(51), ''],
  ])('should report the %s as invalid', (label, firstName, lastName) => {
    expect(parseProfileNames(firstName, lastName)).toEqual({
      ok: false,
      message: `${label} is required (max 50 characters)`,
    });
  });
});

describe('hasFieldOutside', () => {
  it.each([
    [false, 'an empty body', {}],
    [false, 'only allowed fields', { name: 'Anna' }],
    [true, 'an unknown field', { name: 'Anna', role: 'admin' }],
  ])('should return %s for %s', (expected, _case, body) => {
    expect(hasFieldOutside(body, ['name'])).toBe(expected);
  });
});
