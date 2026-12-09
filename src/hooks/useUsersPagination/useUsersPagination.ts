import { useState } from 'react';
import { useUsers } from '@/hooks/useUsers/useUsers';
import { USERS_DEFAULT_LIMIT } from '@shared/users';

// The page and the page size of the admin users list, with the data of the
// page. `page` counts from 0.
export function useUsersPagination() {
  const [pageSize, setPageSize] = useState(USERS_DEFAULT_LIMIT);
  const [page, setPage] = useState(0);

  const { users, total, isPending, isError, isPlaceholderData, refetch } =
    useUsers(page, pageSize);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // Users deleted meanwhile can leave the current page past the last one. The
  // page cannot be derived from the total: the data of the page asked for is
  // what says so, and it is already empty. So go back to the last page instead
  // of showing an empty table. Not after an error: with no data the total
  // reads 0 and the page would reset. Set while rendering, not in an effect,
  // so the empty page is never painted.
  if (!isPending && !isError && !isPlaceholderData && page > totalPages - 1) {
    setPage(totalPages - 1);
  }

  const goToPrevious = () => setPage((current) => Math.max(0, current - 1));
  const goToNext = () =>
    setPage((current) => Math.min(totalPages - 1, current + 1));

  // A new size changes what every page holds: start again from the first.
  const changePageSize = (size: number) => {
    setPageSize(size);
    setPage(0);
  };

  const retry = () => void refetch();

  return {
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
  };
}
