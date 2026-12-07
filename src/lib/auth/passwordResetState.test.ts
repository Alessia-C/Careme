import { describe, expect, it } from 'vitest';
import {
  isPasswordResetState,
  PASSWORD_RESET_STATE,
} from './passwordResetState';

describe('isPasswordResetState', () => {
  it('recognises the state sent after a reset', () => {
    expect(isPasswordResetState(PASSWORD_RESET_STATE)).toBe(true);
  });

  it.each([null, undefined, 'passwordReset', {}, { passwordReset: 'true' }])(
    'rejects %j',
    (state) => {
      expect(isPasswordResetState(state)).toBe(false);
    },
  );
});
