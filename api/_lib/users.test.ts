import { describe, expect, it } from 'vitest';
import { makeReq, makeRes } from './test-helpers.js';
import {
  requireAdminTargetId,
  sendAdminRequired,
  sendUserNotFound,
} from './users.js';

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

describe('requireAdminTargetId', () => {
  const targetId = '123e4567-e89b-42d3-a456-426614174000';

  function call(role: 'admin' | 'user', id: string) {
    const { res, asExpress } = makeRes();
    const req = Object.assign(makeReq('GET'), { params: { id } });
    const result = requireAdminTargetId(req, asExpress, { role });
    return { res, result };
  }

  it('should return the id to an admin, without answering', () => {
    const { res, result } = call('admin', targetId);

    expect(result).toBe(targetId);
    expect(res.status).not.toHaveBeenCalled();
  });

  // The malformed id shows that the role is checked before the id.
  it.each([targetId, 'not-a-uuid'])(
    'should answer 403 to a user who is not an admin (id %s)',
    (id) => {
      const { res, result } = call('user', id);

      expect(result).toBeUndefined();
      expect(res.status).toHaveBeenCalledWith(403);
    },
  );

  it('should answer 404 to an admin when the id is not a uuid', () => {
    const { res, result } = call('admin', 'not-a-uuid');

    expect(result).toBeUndefined();
    expect(res.status).toHaveBeenCalledWith(404);
  });
});
