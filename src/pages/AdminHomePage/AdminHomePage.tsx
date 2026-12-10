import { useCallback, useState } from 'react';
import Feedback from '@/components/Feedback/Feedback';
import PageHeader from '@/components/PageHeader/PageHeader';
import VisuallyHiddenStatus from '@/components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import { useTimedFlag } from '@/hooks/useTimedFlag/useTimedFlag';
import { useUsersPagination } from '@/hooks/useUsersPagination/useUsersPagination';
import type { UserCreatedNotice } from '@/lib/users/userForm';
import { USERS_DEFAULT_LIMIT } from '@shared/users';
import AddUserDrawer from './components/AddUserDrawer/AddUserDrawer';
import UsersListContent from './components/UsersListContent/UsersListContent';
import styles from './AdminHomePage.module.css';

// The sizes the admin can pick, all within the API maximum (20).
const PAGE_SIZES = [5, USERS_DEFAULT_LIMIT, 20];

// Home of the admin: the list of all users, one page at a time, with the
// pagination in the footer of the table.
const AdminHomePage = () => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  // A new key remounts the drawer, so the form starts empty every time it
  // opens. The drawer is not remounted on close: the native dialog gives the
  // focus back to the Create user button.
  const [drawerKey, setDrawerKey] = useState(0);
  // The message stays set after it disappears, so its box does not empty
  // before it is gone.
  const [notice, setNotice] = useState<UserCreatedNotice | null>(null);
  const [isNoticeShown, setIsNoticeShown] = useTimedFlag();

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

  const openDrawer = useCallback(() => {
    setDrawerKey((key) => key + 1);
    setIsDrawerOpen(true);
  }, []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const showNotice = useCallback(
    (created: UserCreatedNotice) => {
      setNotice(created);
      setIsNoticeShown(true);
    },
    [setIsNoticeShown],
  );

  return (
    <div className={styles.page}>
      <title>Users – Careme</title>
      <PageHeader
        title="Users list"
        actionLabel="Create user"
        onAction={openDrawer}
      />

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

      <AddUserDrawer
        key={drawerKey}
        open={isDrawerOpen}
        onClose={closeDrawer}
        onCreated={showNotice}
      />

      {/* Always in the page, and only its content changes, like the status
          above: a live region that appears already filled is not announced by
          many screen readers. */}
      <div className={styles.notice} aria-live="polite">
        {isNoticeShown && notice && <Feedback {...notice} />}
      </div>
    </div>
  );
};

export default AdminHomePage;
