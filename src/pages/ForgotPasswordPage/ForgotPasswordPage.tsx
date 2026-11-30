import { useState } from 'react';
import { Navigate } from 'react-router';
import AuthLayout from '../../components/AuthLayout/AuthLayout';
import AuthMessage from '../../components/AuthMessage/AuthMessage';
import { isAuthenticated } from '../../lib/auth';
import ForgotPasswordForm from './components/ForgotPasswordForm/ForgotPasswordForm';
import styles from './ForgotPasswordPage.module.css';

const PAGE_INFO = {
  title: 'Forgot password – Careme',
  heading: 'Forgot password',
  description: 'Enter your email and we’ll send you a link to reset it.',
};

// The same confirmation whether or not the email is registered: the page must
// not reveal which accounts exist.
function ForgotPasswordPage() {
  const [isSent, setIsSent] = useState(false);

  // A signed-in user has no password to recover: send them back to the app.
  if (isAuthenticated()) {
    return <Navigate to="/" replace />;
  }

  if (isSent) {
    return (
      <AuthMessage
        title="Check your email – Careme"
        heading="Check your email"
        description="If the email is registered, you will receive a link to reset your password."
        panelClassName={styles.forgotPanel}
      />
    );
  }

  return (
    <AuthLayout info={PAGE_INFO} panelClassName={styles.forgotPanel}>
      <ForgotPasswordForm onSuccess={() => setIsSent(true)} />
    </AuthLayout>
  );
}

export default ForgotPasswordPage;
