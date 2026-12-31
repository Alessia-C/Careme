import { Link } from 'react-router';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import {
  CAPTCHA_PENDING_HINT,
  INVALID_FORM_FEEDBACK,
} from '@/lib/feedbackMessages';
import Feedback from '@/components/Feedback/Feedback';
import Turnstile from '@/components/Turnstile/Turnstile';
import ValidatedInput from '@/components/ValidatedInput/ValidatedInput';
import authFormStyles from '@/components/AuthLayout/AuthForm.module.css';
import { useCaptcha } from '@/hooks/useCaptcha/useCaptcha';
import { useForm } from '@/hooks/useForm/useForm';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';
import { requestPasswordReset } from '@/lib/auth/authApi';
import { COMMON_AUTH_ERROR_DESCRIPTIONS } from '@/lib/auth/authErrors';
import { validateEmail } from '@shared/validation';

interface ForgotPasswordFormProps {
  onSuccess: () => void;
}

const ForgotPasswordForm = ({ onSuccess }: ForgotPasswordFormProps) => {
  const { values, isValid, field } = useForm({
    email: { validate: validateEmail, error: 'Enter a valid email address' },
  });
  const captcha = useCaptcha();
  // Only the token is missing: the form itself has nothing to fix.
  const isWaitingForCaptcha = isValid && !captcha.hasToken;
  const { isSubmitting, errorReason, isInvalidAttempt, handleSubmit } =
    useSubmit({
      isValid: isValid && captcha.hasToken,
      action: async () => {
        const result = await requestPasswordReset({
          email: values.email,
          captchaToken: captcha.token,
        });
        captcha.reset();
        return result;
      },
      onSuccess,
    });

  return (
    <>
      {isInvalidAttempt && !isWaitingForCaptcha && (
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
        <Turnstile onToken={captcha.onToken} resetCount={captcha.resetCount} />
        <div className={authFormStyles.actions}>
          <SubmitButton
            label={isSubmitting ? 'Sending…' : 'Send reset link'}
            isDisabled={!isValid || !captcha.hasToken}
            isSubmitting={isSubmitting}
            hint={isWaitingForCaptcha ? CAPTCHA_PENDING_HINT : undefined}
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
