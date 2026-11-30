import { isObject } from '../../shared/validation';

// Navigation state that tells the login page the password was just reset, so it
// can confirm the change.
export const PASSWORD_RESET_STATE = { passwordReset: true };

export function isPasswordResetState(state: unknown): boolean {
  return isObject(state) && state.passwordReset === true;
}
