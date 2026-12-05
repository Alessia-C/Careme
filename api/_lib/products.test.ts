import { describe, expect, it } from 'vitest';
import { sendProductNotFound } from './products.js';
import { makeRes } from './test-helpers.js';

describe('sendProductNotFound', () => {
  it('should answer 404 with the product message', () => {
    const { res, asExpress } = makeRes();

    sendProductNotFound(asExpress);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'Product not found' });
  });
});
