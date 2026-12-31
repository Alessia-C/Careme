import { useState } from 'react';
import { Link } from 'react-router';
import authFormStyles from '@/components/AuthLayout/AuthForm.module.css';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import {
  CAPTCHA_PENDING_HINT,
  INVALID_FORM_FEEDBACK,
} from '@/lib/feedbackMessages';
import Feedback from '@/components/Feedback/Feedback';
import Turnstile from '@/components/Turnstile/Turnstile';
import ValidatedInput from '@/components/ValidatedInput/ValidatedInput';
import { useCaptcha } from '@/hooks/useCaptcha/useCaptcha';
import { useForm } from '@/hooks/useForm/useForm';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';
import { signup } from '@/lib/auth/authApi';
import { COMMON_AUTH_ERROR_DESCRIPTIONS } from '@/lib/auth/authErrors';
import {
  validateEmail,
  validateInput,
  validatePassword,
} from '@shared/validation';
import Checkbox from '@/components/Checkbox/Checkbox';
import PasswordFields from '@/components/PasswordFields/PasswordFields';
import PrivacyPolicyButton from '@/components/PrivacyPolicyButton/PrivacyPolicyButton';

const PRIVACY_REQUIRED_ERROR =
  'You need to accept the Privacy Policy to create an account.';

interface SignupFormProps {
  onSuccess: () => void;
}

const SignupForm = ({ onSuccess }: SignupFormProps) => {
  const { values, isValid, field } = useForm({
    firstName: { validate: validateInput, error: 'First name is required' },
    lastName: { validate: validateInput, error: 'Last name is required' },
    email: { validate: validateEmail, error: 'Enter a valid email address' },
    password: { validate: validatePassword },
    confirmPassword: {
      validate: (confirm, current) => confirm === current.password,
    },
  });
  const captcha = useCaptcha();
  // Not in useForm: it only holds text values.
  const [hasAcceptedPrivacy, setHasAcceptedPrivacy] = useState(false);
  const [hasLeftPrivacy, setHasLeftPrivacy] = useState(false);
  // Only the token is missing: the form itself has nothing to fix.
  const isWaitingForCaptcha =
    isValid && hasAcceptedPrivacy && !captcha.hasToken;
  const { isSubmitting, errorReason, isInvalidAttempt, handleSubmit } =
    useSubmit({
      isValid: isValid && hasAcceptedPrivacy && captcha.hasToken,
      action: async () => {
        const result = await signup({
          firstName: values.firstName,
          lastName: values.lastName,
          email: values.email,
          password: values.password,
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
        data-testid="signup-form"
      >
        <ValidatedInput
          label="First Name*"
          placeholder="John"
          autoComplete="given-name"
          required
          field={field('firstName')}
        />
        <ValidatedInput
          label="Last Name*"
          placeholder="Doe"
          autoComplete="family-name"
          required
          field={field('lastName')}
        />
        <ValidatedInput
          label="Email*"
          type="email"
          placeholder="john@example.com"
          autoComplete="email"
          required
          field={field('email')}
        />
        <PasswordFields
          password={field('password')}
          confirmPassword={field('confirmPassword')}
        />
        <Turnstile onToken={captcha.onToken} resetCount={captcha.resetCount} />
        <div className={authFormStyles.actions}>
          <Checkbox
            name="privacy"
            required
            checked={hasAcceptedPrivacy}
            onChange={(event) => setHasAcceptedPrivacy(event.target.checked)}
            onBlur={() => setHasLeftPrivacy(true)}
            // A refused submit also explains it: the user may never have
            // reached the checkbox.
            error={
              (hasLeftPrivacy || isInvalidAttempt) && !hasAcceptedPrivacy
                ? PRIVACY_REQUIRED_ERROR
                : undefined
            }
          >
            I confirm that I have read the <PrivacyPolicyButton />
            .*
          </Checkbox>
          <SubmitButton
            label={isSubmitting ? 'Creating account…' : 'Create account'}
            isDisabled={!isValid || !hasAcceptedPrivacy || !captcha.hasToken}
            isSubmitting={isSubmitting}
            hint={isWaitingForCaptcha ? CAPTCHA_PENDING_HINT : undefined}
          />
          <p className={authFormStyles.footerRow}>
            Already have an account?{' '}
            <Link to="/login" className={authFormStyles.footerLink}>
              Log in
            </Link>
          </p>
        </div>
      </form>
    </>
  );
};

export default SignupForm;
