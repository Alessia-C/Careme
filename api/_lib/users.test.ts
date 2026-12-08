import { describe, expect, it } from 'vitest';
import { makeRes } from './test-helpers.js';
import { sendAdminRequired, sendUserNotFound } from './users.js';

describe('sendAdminRequired', () => {
  it('should answer 403 with the admin message', () => {
    const { res, asExpress } = makeRes();

    sendAdminRequired(asExpress);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'Admin access required' });
  });
});

describe('sendUserNotFound', () => {
  it('should answer 404 with the user message', () => {
    const { res, asExpress } = makeRes();

    sendUserNotFound(asExpress);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'User not found' });
  });
});
