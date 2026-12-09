import VisuallyHiddenStatus from '@/components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import { useUsersPagination } from '@/hooks/useUsersPagination/useUsersPagination';
import { USERS_DEFAULT_LIMIT } from '@shared/users';
import UsersListContent from './components/UsersListContent/UsersListContent';
import styles from './AdminHomePage.module.css';

// The sizes the admin can pick, all within the API maximum (20).
const PAGE_SIZES = [5, USERS_DEFAULT_LIMIT, 20];

// Home of the admin: the list of all users, one page at a time, with the
// pagination in the footer of the table.
const AdminHomePage = () => {
  const {
    users,
    total,
    page,
    pageSize,
    isPending,
    isError,
    isPlaceholderData,
    goToPrevious,
    goToNext,
    changePageSize,
    retry,
  } = useUsersPagination();

  return (
    <div className={styles.page}>
      <title>Users – Careme</title>
      <h1 className={styles.title}>Users list</h1>

      {/* Always in the page, and only its text changes: a live region that
          appears already filled is not announced by many screen readers. The
          first load has its own status, in the loading state, and the range
          announces itself (see TablePagination). */}
      <VisuallyHiddenStatus>
        {isPlaceholderData ? 'Loading users…' : ''}
      </VisuallyHiddenStatus>

      <UsersListContent
        users={users}
        total={total}
        page={page}
        pageSize={pageSize}
        pageSizeOptions={PAGE_SIZES}
        isPending={isPending}
        isError={isError}
        isPlaceholderData={isPlaceholderData}
        onPrevious={goToPrevious}
        onNext={goToNext}
        onPageSizeChange={changePageSize}
        onRetry={retry}
      />
    </div>
  );
};

export default AdminHomePage;
