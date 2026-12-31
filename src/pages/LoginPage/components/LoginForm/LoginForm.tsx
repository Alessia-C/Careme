import { Link, useNavigate, useSearchParams } from 'react-router';
import authFormStyles from '@/components/AuthLayout/AuthForm.module.css';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import {
  CAPTCHA_PENDING_HINT,
  INVALID_FORM_FEEDBACK,
} from '@/lib/feedbackMessages';
import Feedback from '@/components/Feedback/Feedback';
import PasswordInput from '@/components/PasswordInput/PasswordInput';
import Turnstile from '@/components/Turnstile/Turnstile';
import ValidatedInput from '@/components/ValidatedInput/ValidatedInput';
import { useCaptcha } from '@/hooks/useCaptcha/useCaptcha';
import { useForm } from '@/hooks/useForm/useForm';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';
import { login } from '@/lib/auth/authApi';
import { COMMON_AUTH_ERROR_DESCRIPTIONS } from '@/lib/auth/authErrors';
import { getSafeNextPath } from '@/lib/auth/redirect';
import useAuthStore from '@/stores/authStore';
import { validateEmail } from '@shared/validation';
import styles from './LoginForm.module.css';

const LOGIN_ERROR_DESCRIPTIONS = {
  ...COMMON_AUTH_ERROR_DESCRIPTIONS,
  'invalid-credentials': 'Invalid email or password.',
};

const LoginForm = () => {
  const { values, isValid, field } = useForm({
    email: { validate: validateEmail, error: 'Enter a valid email address' },
    password: { validate: (password) => password.length > 0 },
  });
  const captcha = useCaptcha();
  const setSession = useAuthStore((state) => state.setSession);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const passwordField = field('password');
  // Only the token is missing: the form itself has nothing to fix.
  const isWaitingForCaptcha = isValid && !captcha.hasToken;
  const { isSubmitting, errorReason, isInvalidAttempt, handleSubmit } =
    useSubmit({
      isValid: isValid && captcha.hasToken,
      action: async () => {
        const result = await login({
          email: values.email,
          password: values.password,
          captchaToken: captcha.token,
        });
        captcha.reset();
        return result;
      },
      onSuccess: (result) => {
        setSession(result.user, result.role, result.expiresAt);
        navigate(getSafeNextPath(searchParams.get('next')), { replace: true });
      },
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
          description={LOGIN_ERROR_DESCRIPTIONS[errorReason]}
        />
      )}
      <form
        className={authFormStyles.form}
        onSubmit={handleSubmit}
        noValidate
        data-testid="login-form"
      >
        <ValidatedInput
          label="Email*"
          type="email"
          placeholder="john@example.com"
          autoComplete="email"
          required
          field={field('email')}
        />
        <div className={styles.passwordGroup}>
          <PasswordInput
            label="Password*"
            placeholder="Enter your password"
            autoComplete="current-password"
            requirements={[]}
            required
            value={passwordField.value}
            onChange={passwordField.onChange}
            onBlur={passwordField.onBlur}
            status={passwordField.hasError ? 'error' : 'default'}
          />
          <Link to="/forgot-password" className={styles.forgotPassword}>
            Forgot password?
          </Link>
        </div>
        <Turnstile onToken={captcha.onToken} resetCount={captcha.resetCount} />
        <div className={authFormStyles.actions}>
          <SubmitButton
            label={isSubmitting ? 'Signing in…' : 'Sign in'}
            isDisabled={!isValid || !captcha.hasToken}
            isSubmitting={isSubmitting}
            hint={isWaitingForCaptcha ? CAPTCHA_PENDING_HINT : undefined}
          />
          <p className={authFormStyles.footerRow}>
            You don’t have an account?{' '}
            <Link to="/signup" className={authFormStyles.footerLink}>
              Go to the registration
            </Link>
          </p>
        </div>
      </form>
    </>
  );
};

export default LoginForm;
