import { useState } from 'react';
import PasswordInput from '../PasswordInput/PasswordInput';
import type { FieldBinding } from '../../hooks/useForm/useForm';
import { PASSWORD_POLICY_MESSAGE } from '../../../shared/validation';

const MISMATCH_MESSAGE = 'Passwords do not match';

interface PasswordFieldsProps {
  password: FieldBinding;
  confirmPassword: FieldBinding;
  // Copy of the two fields: the signup and the reset password screens name
  // them differently. The defaults are the signup ones.
  // Shown on the password field instead of the policy message, for an error
  // that comes from outside the field (e.g. it equals the current password).
  passwordError?: string;
  passwordLabel?: string;
  passwordPlaceholder?: string;
  confirmPlaceholder?: string;
}

// The new-password pair shared by signup and reset password: the same policy
// checklist and the same match check everywhere.
const PasswordFields = ({
  password,
  confirmPassword,
  passwordError,
  passwordLabel = 'Password*',
  passwordPlaceholder = 'Create a password',
  confirmPlaceholder = 'Confirm your password',
}: PasswordFieldsProps) => {
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [isConfirmFocused, setIsConfirmFocused] = useState(false);

  return (
    <>
      <PasswordInput
        label={passwordLabel}
        placeholder={passwordPlaceholder}
        autoComplete="new-password"
        value={password.value}
        onChange={password.onChange}
        onFocus={() => setIsPasswordFocused(true)}
        onBlur={() => {
          setIsPasswordFocused(false);
          password.onBlur();
        }}
        required
        // The checklist is visible only while the field has focus; after
        // blur the error message takes its place.
        requirements={isPasswordFocused ? undefined : []}
        status={password.hasError ? 'error' : 'default'}
        errorText={
          password.hasError
            ? (passwordError ?? PASSWORD_POLICY_MESSAGE)
            : undefined
        }
      />
      <PasswordInput
        label="Confirm Password*"
        placeholder={confirmPlaceholder}
        autoComplete="new-password"
        value={confirmPassword.value}
        onChange={confirmPassword.onChange}
        onFocus={() => setIsConfirmFocused(true)}
        onBlur={() => {
          setIsConfirmFocused(false);
          confirmPassword.onBlur();
        }}
        required
        // The one-line help appears on focus and goes away on blur: the room
        // stays, or the submit button below would move under the pointer
        // between mousedown and mouseup.
        reserveHelperSpace
        // While focused the only help is the match check; after blur the
        // error message takes its place.
        requirements={
          isConfirmFocused
            ? [
                {
                  label: 'Passwords match',
                  isMet: (confirm) =>
                    confirm.length > 0 && confirm === password.value,
                },
              ]
            : []
        }
        status={confirmPassword.hasError ? 'error' : 'default'}
        errorText={confirmPassword.hasError ? MISMATCH_MESSAGE : undefined}
      />
    </>
  );
};

export default PasswordFields;
