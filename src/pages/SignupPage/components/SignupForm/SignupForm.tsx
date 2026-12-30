import { Link } from 'react-router';
import authFormStyles from '@/components/AuthLayout/AuthForm.module.css';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import { INVALID_FORM_FEEDBACK } from '@/lib/feedbackMessages';
import Feedback from '@/components/Feedback/Feedback';
import ValidatedInput from '@/components/ValidatedInput/ValidatedInput';
import { useForm } from '@/hooks/useForm/useForm';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';
import { signup } from '@/lib/auth/authApi';
import { COMMON_AUTH_ERROR_DESCRIPTIONS } from '@/lib/auth/authErrors';
import {
  validateEmail,
  validateInput,
  validatePassword,
} from '@shared/validation';
import PasswordFields from '@/components/PasswordFields/PasswordFields';
import PrivacyPolicyButton from '@/components/PrivacyPolicyButton/PrivacyPolicyButton';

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
  const { isSubmitting, errorReason, isInvalidAttempt, handleSubmit } =
    useSubmit({
      isValid,
      action: () =>
        signup({
          firstName: values.firstName,
          lastName: values.lastName,
          email: values.email,
          password: values.password,
        }),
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
        <p className={authFormStyles.note}>
          By creating an account you confirm that you have read the{' '}
          <PrivacyPolicyButton />.
        </p>
        <div className={authFormStyles.actions}>
          <SubmitButton
            label={isSubmitting ? 'Creating account…' : 'Create account'}
            isDisabled={!isValid}
            isSubmitting={isSubmitting}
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
