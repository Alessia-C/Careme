import Table, { type TableColumn } from '@/components/Table/Table';
import TablePagination from '@/components/Table/TablePagination';
import { getUserInitials } from '@/lib/account/userInitials';
import type { UserListItem } from '@/lib/users/usersApi';
import type { Role, UserStatus } from '@shared/validation';
import styles from './UsersTable.module.css';

interface UsersTablePagination {
  // Counts from 0.
  page: number;
  pageSize: number;
  total: number;
  pageSizeOptions: number[];
  onPageSizeChange: (size: number) => void;
  onPrevious: () => void;
  onNext: () => void;
}

interface UsersTableProps {
  users: UserListItem[];
  pagination: UsersTablePagination;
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

const COLUMNS: TableColumn<UserListItem>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (user) => (
      <div className={styles.name}>
        {/* Decorative: the name next to it already says who the user is. */}
        <span
          aria-hidden="true"
          className={`${styles.avatar} ${user.role === 'admin' ? styles.avatarAdmin : ''}`}
        >
          {getUserInitials({
            firstName: user.first_name,
            lastName: user.last_name,
            email: user.email,
          })}
        </span>
        <strong>{getFullName(user)}</strong>
      </div>
    ),
  },
  { id: 'email', header: 'Email', cell: (user) => user.email },
  {
    id: 'role',
    header: 'Role',
    cell: (user) => (
      <span
        className={`${styles.role} ${user.role === 'admin' ? styles.roleAdmin : ''}`}
      >
        {ROLE_LABELS[user.role]}
      </span>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    cell: (user) => (
      <span
        className={`${styles.status} ${user.status === 'blocked' ? styles.statusBlocked : ''}`}
      >
        <span aria-hidden="true" className={styles.dot} />
        {STATUS_LABELS[user.status]}
      </span>
    ),
  },
];

const getUserKey = (user: UserListItem) => user.id;

// The users of the admin list, read only, with the pagination in its footer.
const UsersTable = ({ users, pagination }: UsersTableProps) => (
  <Table
    label="Users"
    columns={COLUMNS}
    rows={users}
    getRowKey={getUserKey}
    footer={<TablePagination {...pagination} />}
  />
);

export default UsersTable;
