import { useNavigate } from 'react-router';
import Button from '../../../../components/Button/Button';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import { INVALID_FORM_FEEDBACK } from '@/lib/feedbackMessages';
import Feedback from '../../../../components/Feedback/Feedback';
import PasswordFields from '../../../../components/PasswordFields/PasswordFields';
import authFormStyles from '../../../../components/AuthLayout/AuthForm.module.css';
import { useForm } from '../../../../hooks/useForm/useForm';
import { useSubmit } from '../../../../hooks/useSubmit/useSubmit';
import { resetPassword } from '../../../../lib/authApi';
import { COMMON_AUTH_ERROR_DESCRIPTIONS } from '../../../../lib/authErrors';
import type { RecoveryTokens } from '../../../../lib/resetFragment';
import { PASSWORD_RESET_STATE } from '../../../../lib/passwordResetState';
import {
  PASSWORD_POLICY_MESSAGE,
  SAME_PASSWORD_MESSAGE,
  validatePassword,
} from '../../../../../shared/validation';
import InvalidLinkMessage from '../InvalidLinkMessage/InvalidLinkMessage';
import styles from './ResetPasswordForm.module.css';

const RESET_ERROR_DESCRIPTIONS = {
  ...COMMON_AUTH_ERROR_DESCRIPTIONS,
  'same-password': SAME_PASSWORD_MESSAGE,
  'weak-password': PASSWORD_POLICY_MESSAGE,
};

interface ResetPasswordFormProps {
  tokens: RecoveryTokens;
}

const ResetPasswordForm = ({ tokens }: ResetPasswordFormProps) => {
  const navigate = useNavigate();
  const { values, isValid, field } = useForm({
    password: { validate: validatePassword },
    confirmPassword: {
      validate: (confirm, current) => confirm === current.password,
    },
  });
  const { isSubmitting, errorReason, isInvalidAttempt, handleSubmit } =
    useSubmit({
      isValid,
      action: () =>
        resetPassword({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          password: values.password,
        }),
      onSuccess: () => {
        // The reset does not sign the user in: the login page confirms the change
        // and the user signs in with the new password.
        navigate('/login', { replace: true, state: PASSWORD_RESET_STATE });
      },
    });

  // The link is spent or was never valid: a new password cannot be set with it.
  if (errorReason === 'invalid-link') {
    return <InvalidLinkMessage shouldFocusLink />;
  }

  return (
    <>
      {isInvalidAttempt && (
        <Feedback status="error" {...INVALID_FORM_FEEDBACK} />
      )}
      {errorReason && (
        <Feedback
          status="error"
          title="Something went wrong"
          description={RESET_ERROR_DESCRIPTIONS[errorReason]}
        />
      )}
      <form
        className={authFormStyles.form}
        onSubmit={handleSubmit}
        noValidate
        data-testid="reset-password-form"
      >
        <PasswordFields
          password={field('password')}
          confirmPassword={field('confirmPassword')}
          passwordLabel="New Password*"
          passwordPlaceholder="Enter your password"
          confirmPlaceholder="Enter your password"
        />
        <div className={styles.actions}>
          <SubmitButton
            label={isSubmitting ? 'Resetting…' : 'Reset password'}
            isDisabled={!isValid}
            isSubmitting={isSubmitting}
            fullWidth
          />
          <Button
            label="Cancel"
            variant="secondary"
            appearance="outline"
            fullWidth
            // The request cannot be taken back once sent.
            aria-disabled={isSubmitting}
            onClick={() => navigate('/login')}
          />
        </div>
      </form>
    </>
  );
};

export default ResetPasswordForm;
