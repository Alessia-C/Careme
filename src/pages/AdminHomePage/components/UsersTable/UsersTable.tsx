import { useMemo } from 'react';
import menuButton from '@/assets/icons/menu-button.svg';
import Table, { type TableColumn } from '@/components/Table/Table';
import TablePagination from '@/components/Table/TablePagination';
import { getUserInitials } from '@/lib/account/userInitials';
import { ROLE_LABELS, STATUS_LABELS } from '@/lib/users/userLabels';
import type { UserListItem } from '@/lib/users/usersApi';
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
  // The admin chose a user to see.
  onSelect: (user: UserListItem) => void;
}

// A profile can have no name: the cell shows a dash, not an empty box.
function getFullName({ first_name, last_name }: UserListItem) {
  const fullName = `${first_name} ${last_name}`.trim();
  return fullName === '' ? '—' : fullName;
}

// What names the user to a screen reader: the email stands in for a missing
// name, so every button has a different, non-empty name.
const getLabelOf = (user: UserListItem) => {
  const fullName = getFullName(user);
  return fullName === '—' ? user.email : fullName;
};

const getColumns = (
  onSelect: (user: UserListItem) => void,
): TableColumn<UserListItem>[] => [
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
      <span className={user.role === 'admin' ? styles.roleAdmin : undefined}>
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
  {
    id: 'actions',
    header: 'Actions',
    cell: (user) => (
      <button
        type="button"
        className={styles.menuButton}
        aria-label={`Open details of ${getLabelOf(user)}`}
        onClick={() => onSelect(user)}
      >
        {/* Decorative: the button has its own name. */}
        <img src={menuButton} alt="" />
      </button>
    ),
  },
];

const getUserKey = (user: UserListItem) => user.id;

// The users of the admin list, with the pagination in its footer.
const UsersTable = ({ users, pagination, onSelect }: UsersTableProps) => {
  // Same columns while the page keeps the same onSelect.
  const columns = useMemo(() => getColumns(onSelect), [onSelect]);
  return (
    <Table
      label="Users"
      columns={columns}
      rows={users}
      getRowKey={getUserKey}
      footer={<TablePagination {...pagination} />}
    />
  );
};

export default UsersTable;
