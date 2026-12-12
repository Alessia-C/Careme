import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '@/components/Button/Button';
import Feedback from '@/components/Feedback/Feedback';
import VisuallyHidden from '@/components/VisuallyHidden/VisuallyHidden';
import SearchField from '@/components/SearchField/SearchField';
import VisuallyHiddenStatus from '@/components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import { useTimedFlag } from '@/hooks/useTimedFlag/useTimedFlag';
import { useUsersPagination } from '@/hooks/useUsersPagination/useUsersPagination';
import type { UserCreatedNotice } from '@/lib/users/userForm';
import type { UserListItem } from '@/lib/users/usersApi';
import { USERS_DEFAULT_LIMIT } from '@shared/users';
import AddUserDrawer from './components/AddUserDrawer/AddUserDrawer';
import DeleteUserModal from './components/DeleteUserModal/DeleteUserModal';
import UserDetailDrawer from './components/UserDetailDrawer/UserDetailDrawer';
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
  // focus back to the Add user button.
  const [drawerKey, setDrawerKey] = useState(0);
  // The user whose detail is open. A new key remounts the drawer, so the view
  // starts over, with the cached user shown at once, every time it opens.
  const [selectedUser, setSelectedUser] = useState<UserListItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailKey, setDetailKey] = useState(0);
  // Asked to confirm: the modal is open while there is one. It opens over the
  // detail drawer too, which stays below until the user is deleted.
  const [userToDelete, setUserToDelete] = useState<UserListItem | null>(null);
  // The button that opened the modal is gone after a deletion, and the focus
  // would fall to the body: it goes to the page, counted so that a second
  // deletion moves it again.
  const [focusPageCount, setFocusPageCount] = useState(0);
  const pageRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<UserCreatedNotice | null>(null);
  // Only a success goes away by itself. An info message (the email to set the
  // password was not sent) is something the admin may have to act on, so it
  // stays until they close it.
  const [isSuccessShown, setIsSuccessShown] = useTimedFlag();

  const {
    users,
    total,
    page,
    pageSize,
    search,
    isPending,
    isError,
    isPlaceholderData,
    goToPrevious,
    goToNext,
    changePageSize,
    changeSearch,
    retry,
  } = useUsersPagination();

  const openDrawer = useCallback(() => {
    setDrawerKey((key) => key + 1);
    setIsDrawerOpen(true);
  }, []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const openDetail = useCallback((user: UserListItem) => {
    setSelectedUser(user);
    setDetailKey((key) => key + 1);
    setIsDetailOpen(true);
  }, []);
  const closeDetail = useCallback(() => setIsDetailOpen(false), []);
  const requestDelete = useCallback(
    (user: UserListItem) => setUserToDelete(user),
    [],
  );
  const cancelDelete = useCallback(() => setUserToDelete(null), []);
  const showNotice = useCallback(
    (created: UserCreatedNotice) => {
      setNotice(created);
      setIsSuccessShown(created.status === 'success');
    },
    [setIsSuccessShown],
  );
  const closeNotice = useCallback(() => setNotice(null), []);
  const handleDeleted = useCallback(() => {
    setUserToDelete(null);
    // The user is gone: the drawer closes and stops asking for it.
    setIsDetailOpen(false);
    setSelectedUser(null);
    showNotice({ status: 'success', title: 'User deleted successfully' });
    setFocusPageCount((count) => count + 1);
  }, [showNotice]);
  let statusMessage = '';
  if (isPlaceholderData) {
    statusMessage = 'Loading users…';
  } else if (search !== '' && !isPending && !isError && total === 0) {
    statusMessage = 'No users found';
  }
  const isInfoNotice = notice?.status === 'info';

  // After the dialogs, whose effects run first and give the focus back to the
  // button that opened them.
  useEffect(() => {
    if (focusPageCount > 0) {
      pageRef.current?.focus();
    }
  }, [focusPageCount]);

  return (
    <div ref={pageRef} tabIndex={-1} className={styles.page}>
      <title>Users – Careme</title>
      {/* The design has no visible title: the page keeps its h1 for assistive
          technology, like the products page. */}
      <VisuallyHidden as="h1">Users list</VisuallyHidden>
      <div className={styles.toolbar}>
        <SearchField
          label="Search users by name or email"
          placeholder="Search by name or email"
          onSearch={changeSearch}
        />
        {/* The label is short, as in the design; the accessible name says what
            is added. It contains the visible text (WCAG 2.5.3). */}
        <div className={styles.addAction}>
          <Button
            label="Add"
            aria-label="Add user"
            size="large"
            fullWidth
            onClick={openDrawer}
          />
        </div>
      </div>

      {/* Always in the page, and only its text changes: a live region that
          appears already filled is not announced by many screen readers. The
          first load has its own status, in the loading state, and the range
          announces itself (see TablePagination). A search with no match has
          its own message: nothing else would tell a screen reader the list
          changed. */}
      <VisuallyHiddenStatus>{statusMessage}</VisuallyHiddenStatus>

      <UsersListContent
        users={users}
        total={total}
        page={page}
        pageSize={pageSize}
        pageSizeOptions={PAGE_SIZES}
        search={search}
        isPending={isPending}
        isError={isError}
        isPlaceholderData={isPlaceholderData}
        onPrevious={goToPrevious}
        onNext={goToNext}
        onPageSizeChange={changePageSize}
        onRetry={retry}
        onSelect={openDetail}
      />

      {/* The keys have a prefix: both counters start at 0, and siblings
          cannot share a key. */}
      <AddUserDrawer
        key={`add-${drawerKey}`}
        open={isDrawerOpen}
        onClose={closeDrawer}
        onCreated={showNotice}
      />

      <UserDetailDrawer
        key={`detail-${detailKey}`}
        open={isDetailOpen}
        selected={selectedUser}
        onClose={closeDetail}
        onDelete={requestDelete}
      />

      <DeleteUserModal
        user={userToDelete}
        onCancel={cancelDelete}
        onDeleted={handleDeleted}
      />

      {/* Always in the page, and only its content changes, like the status
          above: a live region that appears already filled is not announced by
          many screen readers. */}
      <div className={styles.notice} aria-live="polite">
        {notice && (isInfoNotice || isSuccessShown) && (
          <Feedback
            {...notice}
            onClose={isInfoNotice ? closeNotice : undefined}
          />
        )}
      </div>
    </div>
  );
};

export default AdminHomePage;
