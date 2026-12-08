import { describe, expect, it } from 'vitest';
import { parseProfileNames } from './validation.js';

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
