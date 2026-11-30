import { useState } from 'react';
import PasswordInput from '../PasswordInput/PasswordInput';
import type { FieldBinding } from '../../hooks/useForm/useForm';

interface PasswordFieldsProps {
  password: FieldBinding;
  confirmPassword: FieldBinding;
  // Copy of the two fields: the signup and the reset password screens name
  // them differently. The defaults are the signup ones.
  passwordLabel?: string;
  passwordPlaceholder?: string;
  confirmPlaceholder?: string;
}

// The new-password pair shared by signup and reset password: the same policy
// checklist and the same match check everywhere.
const PasswordFields = ({
  password,
  confirmPassword,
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
        // blur only the error status remains.
        requirements={isPasswordFocused ? undefined : []}
        status={password.hasError ? 'error' : 'default'}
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
        // Reuses the checklist as the only message for this field, shown
        // only while focused.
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
      />
    </>
  );
};

export default PasswordFields;
