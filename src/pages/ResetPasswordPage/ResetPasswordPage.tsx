import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import AuthLayout from '../../components/AuthLayout/AuthLayout';
import { isAuthenticated } from '../../lib/auth';
import { parseRecoveryFragment } from '../../lib/resetFragment';
import InvalidLinkMessage from './components/InvalidLinkMessage/InvalidLinkMessage';
import ResetPasswordForm from './components/ResetPasswordForm/ResetPasswordForm';
import styles from './ResetPasswordPage.module.css';

const PAGE_INFO = {
  title: 'Reset password – Careme',
  heading: 'Reset Password',
};

// Opened from the emailed link, which carries the recovery tokens in the URL
// fragment. The tokens are kept in memory and removed from the address bar.
function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  // Kept here because the fragment is removed below.
  const [linkHash, setLinkHash] = useState(location.hash);
  // A new link opened in the same tab changes only the fragment and the page
  // stays mounted: take it over while rendering.
  if (location.hash && location.hash !== linkHash) {
    setLinkHash(location.hash);
  }
  const tokens = parseRecoveryFragment(linkHash);

  useEffect(() => {
    // The window, not `location`: the redirect below may have already left.
    if (window.location.hash) {
      // Through the router, not history.replaceState, which would wipe the
      // router's own state (see LoginPage). Navigating without the hash keeps
      // the tokens out of the address bar, the history and a reload.
      navigate(
        { pathname: location.pathname, search: location.search },
        { replace: true, state: null },
      );
    }
  }, [location, navigate]);

  // A signed-in user has no recovery link to follow: send them back to the app.
  if (isAuthenticated()) {
    return <Navigate to="/" replace />;
  }

  return (
    <AuthLayout info={PAGE_INFO} panelClassName={styles.resetPanel}>
      {tokens ? (
        // A new link starts a new form, without the outcome of the old one.
        <ResetPasswordForm key={linkHash} tokens={tokens} />
      ) : (
        <InvalidLinkMessage />
      )}
    </AuthLayout>
  );
}

export default ResetPasswordPage;
