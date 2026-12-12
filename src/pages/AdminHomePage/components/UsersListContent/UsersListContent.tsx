import Button from '@/components/Button/Button';
import ContentState from '@/components/ContentState/ContentState';
import type { UserListItem } from '@/lib/users/usersApi';
import UsersTable from '../UsersTable/UsersTable';
import styles from './UsersListContent.module.css';

interface UsersListContentProps {
  users: UserListItem[];
  total: number;
  // Counts from 0.
  page: number;
  pageSize: number;
  pageSizeOptions: number[];
  isPending: boolean;
  isError: boolean;
  // True while the shown page is the previous one, waiting for the new one.
  isPlaceholderData: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onPageSizeChange: (size: number) => void;
  onRetry: () => void;
  // The admin chose a user to see.
  onSelect: (user: UserListItem) => void;
}

// What the admin home shows under its title: the loading, error and empty
// states, or the table with its pagination footer.
const UsersListContent = ({
  users,
  total,
  page,
  pageSize,
  pageSizeOptions,
  isPending,
  isError,
  isPlaceholderData,
  onPrevious,
  onNext,
  onPageSizeChange,
  onRetry,
  onSelect,
}: UsersListContentProps) => {
  if (isPending) {
    return <ContentState status="loading" title="Loading users…" />;
  }

  if (isError) {
    return (
      <ContentState
        status="error"
        title="We couldn’t load the users"
        text="Please check your connection and try again."
      >
        <div className={styles.actions}>
          <div className={styles.action}>
            <Button
              label="Try again"
              onClick={onRetry}
              size="large"
              fullWidth
            />
          </div>
          {/* The error replaces the table, and with it the pagination: without
              this the admin could not leave a page that fails. */}
          {page > 0 && (
            <div className={styles.action}>
              <Button
                label="Previous page"
                variant="secondary"
                appearance="outline"
                size="large"
                fullWidth
                onClick={onPrevious}
              />
            </div>
          )}
        </div>
      </ContentState>
    );
  }

  if (total === 0) {
    return <ContentState title="No users yet" />;
  }

  return (
    <div aria-busy={isPlaceholderData}>
      <UsersTable
        users={users}
        onSelect={onSelect}
        pagination={{
          page,
          pageSize,
          total,
          pageSizeOptions,
          onPageSizeChange,
          onPrevious,
          onNext,
        }}
      />
    </div>
  );
};

export default UsersListContent;
