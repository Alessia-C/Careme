import type { ChangeEvent } from 'react';
import Select from '@/components/Select/Select';
import VisuallyHiddenStatus from '@/components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import { useUsersPagination } from '@/hooks/useUsersPagination/useUsersPagination';
import { USERS_DEFAULT_LIMIT } from '@shared/users';
import UsersListContent from './components/UsersListContent/UsersListContent';
import styles from './AdminHomePage.module.css';

// The sizes the admin can pick, all within the API maximum (20). The small
// ones are there to see the pagination work with few users.
const PAGE_SIZES = [2, 5, USERS_DEFAULT_LIMIT, 20];

// Home of the admin: the list of all users, one page at a time, with
// "Previous" and "Next" below the table.
const AdminHomePage = () => {
  const {
    users,
    total,
    page,
    pageSize,
    totalPages,
    isPending,
    isError,
    isPlaceholderData,
    goToPrevious,
    goToNext,
    changePageSize,
    retry,
  } = useUsersPagination();

  const handlePageSizeChange = (event: ChangeEvent<HTMLSelectElement>) =>
    changePageSize(Number(event.target.value));

  return (
    <div className={styles.page}>
      <title>Users – Careme</title>
      <div className={styles.header}>
        <h1 className={styles.title}>Users list</h1>
        <div className={styles.pageSize}>
          <Select
            label="Users per page"
            value={pageSize}
            onChange={handlePageSizeChange}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Always in the page, and only its text changes: a live region that
          appears already filled is not announced by many screen readers. The
          first load has its own status, in the loading state, and the page
          position announces itself (see UsersPagination). */}
      <VisuallyHiddenStatus>
        {isPlaceholderData ? 'Loading users…' : ''}
      </VisuallyHiddenStatus>

      <UsersListContent
        users={users}
        total={total}
        page={page}
        totalPages={totalPages}
        isPending={isPending}
        isError={isError}
        isPlaceholderData={isPlaceholderData}
        onPrevious={goToPrevious}
        onNext={goToNext}
        onRetry={retry}
      />
    </div>
  );
};

export default AdminHomePage;
