import {
  getUserFullName,
  getUserInitials,
  type UserNames,
} from '../../../../lib/userInitials';
import styles from './UserBadge.module.css';

interface UserBadgeProps extends UserNames {
  // Opens the profile of the user.
  onClick: () => void;
}

// A round button with the user's initials that opens the profile. The initials
// are hidden from assistive tech: the button is named after the action and the
// full name, so the letters are not spelled out one by one.
function UserBadge({ firstName, lastName, email, onClick }: UserBadgeProps) {
  const names = { firstName, lastName, email };
  return (
    <button
      type="button"
      aria-label={`Your profile (${getUserFullName(names)})`}
      aria-haspopup="dialog"
      className={styles.badge}
      onClick={onClick}
    >
      <span aria-hidden="true">{getUserInitials(names)}</span>
    </button>
  );
}

export default UserBadge;
