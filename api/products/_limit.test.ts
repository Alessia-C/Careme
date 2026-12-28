import { describe, expect, it } from 'vitest';
import { isProductLimitError, sendProductLimitReached } from './_limit.js';
import { makeRes } from '../_lib/test-helpers.js';

describe('isProductLimitError', () => {
  it('should return true for the products limit code', () => {
    expect(isProductLimitError({ code: 'LP001' })).toBe(true);
  });

  it.each([
    ['null', null],
    ['an error without a code', {}],
    ['another error code', { code: '23505' }],
  ])('should return false for %s', (_label, error) => {
    expect(isProductLimitError(error)).toBe(false);
  });
});

describe('sendProductLimitReached', () => {
  it('should answer 409 with the limit message', () => {
    const { res, asExpress } = makeRes();

    sendProductLimitReached(asExpress);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Product limit reached (max 50)',
    });
  });
});
