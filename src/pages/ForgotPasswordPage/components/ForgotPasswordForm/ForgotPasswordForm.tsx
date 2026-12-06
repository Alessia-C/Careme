import { Link } from 'react-router';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import { INVALID_FORM_FEEDBACK } from '@/lib/feedbackMessages';
import Feedback from '../../../../components/Feedback/Feedback';
import ValidatedInput from '../../../../components/ValidatedInput/ValidatedInput';
import authFormStyles from '../../../../components/AuthLayout/AuthForm.module.css';
import { useForm } from '../../../../hooks/useForm/useForm';
import { useSubmit } from '../../../../hooks/useSubmit/useSubmit';
import { requestPasswordReset } from '../../../../lib/authApi';
import { COMMON_AUTH_ERROR_DESCRIPTIONS } from '../../../../lib/authErrors';
import { validateEmail } from '../../../../../shared/validation';

interface ForgotPasswordFormProps {
  onSuccess: () => void;
}

const ForgotPasswordForm = ({ onSuccess }: ForgotPasswordFormProps) => {
  const { values, isValid, field } = useForm({
    email: { validate: validateEmail, error: 'Enter a valid email address' },
  });
  const { isSubmitting, errorReason, isInvalidAttempt, handleSubmit } =
    useSubmit({
      isValid,
      action: () => requestPasswordReset(values.email),
      onSuccess,
    });

  return (
    <>
      {isInvalidAttempt && (
        <Feedback status="error" {...INVALID_FORM_FEEDBACK} />
      )}
      {errorReason && (
        <Feedback
          status="error"
          title="Something went wrong"
          description={COMMON_AUTH_ERROR_DESCRIPTIONS[errorReason]}
        />
      )}
      <form
        className={authFormStyles.form}
        onSubmit={handleSubmit}
        noValidate
        data-testid="forgot-password-form"
      >
        <ValidatedInput
          label="Email*"
          type="email"
          placeholder="john@example.com"
          autoComplete="email"
          required
          field={field('email')}
        />
        <div className={authFormStyles.actions}>
          <SubmitButton
            label={isSubmitting ? 'Sending…' : 'Send reset link'}
            isDisabled={!isValid}
            isSubmitting={isSubmitting}
          />
          <p className={authFormStyles.footerRow}>
            Remembered your password?{' '}
            <Link to="/login" className={authFormStyles.footerLink}>
              Back to log in
            </Link>
          </p>
        </div>
      </form>
    </>
  );
};

export default ForgotPasswordForm;
