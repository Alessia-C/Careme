import { Link } from 'react-router';
import Feedback from '../../../../components/Feedback/Feedback';
import styles from './InvalidLinkMessage.module.css';

// Shown instead of the form when the link has no usable tokens or the server
// rejects them. The wording does not say why: expired, used and tampered links
// look the same to the user.
const InvalidLinkMessage = () => (
  <>
    <Feedback
      status="error"
      title="This link is no longer valid"
      description="It may have expired or already been used. Request a new password reset email to continue."
    />
    <p className={styles.linkRow}>
      <Link to="/forgot-password" className={styles.link}>
        Request a new link
      </Link>
    </p>
  </>
);

export default InvalidLinkMessage;
