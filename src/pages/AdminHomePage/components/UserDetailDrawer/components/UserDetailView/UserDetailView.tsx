import type { ReactNode } from 'react';
import { ROLE_LABELS, STATUS_LABELS } from '@/lib/users/userLabels';
import type { User } from '@/lib/users/usersApi';
import styles from './UserDetailView.module.css';

interface UserDetailViewProps {
  user: User;
  // A message under the details (e.g. the user was updated).
  feedback?: ReactNode;
}

const UserDetailView = ({ user, feedback }: UserDetailViewProps) => (
  // A long email makes this area scroll. Safari does not let the keyboard
  // reach a scrolling area with nothing to focus in it, so it is a
  // focusable region, with a name for screen readers.
  <div
    className={styles.scroll}
    role="region"
    aria-label="User details"
    tabIndex={0}
  >
    <dl className={styles.details}>
      <div className={styles.row}>
        <dt className={styles.label}>Email</dt>
        <dd className={styles.value}>{user.email}</dd>
      </div>
      <div className={styles.row}>
        <dt className={styles.label}>Role</dt>
        <dd className={styles.value}>{ROLE_LABELS[user.role]}</dd>
      </div>
      <div className={styles.row}>
        <dt className={styles.label}>Status</dt>
        <dd className={styles.value}>{STATUS_LABELS[user.status]}</dd>
      </div>
    </dl>
    {feedback && <div className={styles.feedback}>{feedback}</div>}
  </div>
);

export default UserDetailView;
