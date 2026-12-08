import { describe, expect, it } from 'vitest';
import { makeRes } from './test-helpers.js';
import { sendAdminRequired } from './users.js';

describe('sendAdminRequired', () => {
  it('should answer 403 with the admin message', () => {
    const { res, asExpress } = makeRes();

    sendAdminRequired(asExpress);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'Admin access required' });
  });
});
