import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import AuthLayout from '../../components/AuthLayout/AuthLayout';
import { isAuthenticated } from '../../lib/auth';
import {
  parseRecoveryFragment,
  type RecoveryTokens,
} from '../../lib/resetFragment';
import InvalidLinkMessage from './components/InvalidLinkMessage/InvalidLinkMessage';
import ResetPasswordForm from './components/ResetPasswordForm/ResetPasswordForm';
import styles from './ResetPasswordPage.module.css';

const PAGE_INFO = {
  title: 'Reset password – Careme',
  heading: 'Reset Password',
};

// Opened from the emailed link, which carries the recovery tokens in the URL
// fragment. The tokens are read once and then removed from the address bar.
function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  // Read before the fragment is removed below: after that they are gone.
  const [tokens] = useState<RecoveryTokens | null>(() =>
    parseRecoveryFragment(window.location.hash),
  );

  useEffect(() => {
    if (window.location.hash) {
      // Through the router, not history.replaceState, which would wipe the
      // router's own state (see LoginPage). Navigating without the hash keeps
      // the tokens out of the address bar, the history and a reload.
      navigate(
        { pathname: location.pathname, search: location.search },
        { replace: true, state: null },
      );
    }
    // Runs once on mount: the tokens were read when the page first rendered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A signed-in user has no recovery link to follow: send them back to the app.
  if (isAuthenticated()) {
    return <Navigate to="/" replace />;
  }

  return (
    <AuthLayout info={PAGE_INFO} panelClassName={styles.resetPanel}>
      {tokens ? <ResetPasswordForm tokens={tokens} /> : <InvalidLinkMessage />}
    </AuthLayout>
  );
}

export default ResetPasswordPage;
