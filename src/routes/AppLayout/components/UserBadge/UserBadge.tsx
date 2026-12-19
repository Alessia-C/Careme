import {
  getUserFullName,
  getUserInitials,
  type UserNames,
} from '@/lib/account/userInitials';
import styles from './UserBadge.module.css';

interface UserBadgeProps extends UserNames {
  // Opens the profile of the user.
  onClick: () => void;
}

// A round button with the user's initials that opens the profile. The name
// starts with the visible initials, so voice control ("click JD") works
// (WCAG 2.5.3), and goes on with the action and the full name.
function UserBadge({ firstName, lastName, email, onClick }: UserBadgeProps) {
  const names = { firstName, lastName, email };
  const initials = getUserInitials(names);
  return (
    <button
      type="button"
      aria-label={`${initials}, Your profile (${getUserFullName(names)})`}
      aria-haspopup="dialog"
      className={styles.badge}
      onClick={onClick}
    >
      <span aria-hidden="true">{initials}</span>
    </button>
  );
}

export default UserBadge;
