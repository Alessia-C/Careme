import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import authFormStyles from '@/components/AuthLayout/AuthForm.module.css';
import Feedback from '../../../../components/Feedback/Feedback';
import styles from './InvalidLinkMessage.module.css';

interface InvalidLinkMessageProps {
  // For when the message replaces a form the user was in: the focused button is
  // gone, so the focus moves to the next step. Not set on page load.
  shouldFocusLink?: boolean;
}

// Shown instead of the form when the link has no usable tokens or the server
// rejects them. The wording does not say why: expired, used and tampered links
// look the same to the user.
const InvalidLinkMessage = ({
  shouldFocusLink = false,
}: InvalidLinkMessageProps) => {
  const linkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (shouldFocusLink) {
      linkRef.current?.focus();
    }
  }, [shouldFocusLink]);

  return (
    <>
      <Feedback
        status="error"
        title="This link is no longer valid"
        description="It may have expired or already been used. Request a new password reset email to continue."
      />
      <p className={styles.linkRow}>
        <Link
          ref={linkRef}
          to="/forgot-password"
          className={authFormStyles.footerLink}
        >
          Request a new link
        </Link>
      </p>
    </>
  );
};

export default InvalidLinkMessage;
