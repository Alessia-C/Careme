import { memo } from 'react';
import type { UserListItem } from '@/lib/users/usersApi';
import type { Role, UserStatus } from '@shared/validation';
import styles from './UsersTable.module.css';

interface UsersTableProps {
  users: UserListItem[];
}

const ROLE_LABELS: Record<Role, string> = {
  user: 'User',
  admin: 'Admin',
};

const STATUS_LABELS: Record<UserStatus, string> = {
  active: 'Active',
  blocked: 'Blocked',
};

// A profile can have no name: the cell shows a dash, not an empty box.
function getFullName({ first_name, last_name }: UserListItem) {
  const fullName = `${first_name} ${last_name}`.trim();
  return fullName === '' ? '—' : fullName;
}

// The users of the admin list, read only. Memoized: the page renders again for
// the page size and the announcements, and the table does not change with them.
const UsersTable = memo(({ users }: UsersTableProps) => (
  <div className={styles.wrapper}>
    <table className={styles.table} aria-label="Users">
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Email</th>
          <th scope="col">Role</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {users.map((user) => (
          <tr key={user.id}>
            <td>{getFullName(user)}</td>
            <td>{user.email}</td>
            <td>{ROLE_LABELS[user.role]}</td>
            <td>{STATUS_LABELS[user.status]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
));

export default UsersTable;
