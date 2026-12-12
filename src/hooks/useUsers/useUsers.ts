import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { UnauthorizedError } from '@/lib/api/apiFetch';
import { listUsers, USERS_LIST_QUERY_KEY } from '@/lib/users/usersApi';

// The default is 3 retries with backoff, which would keep the admin waiting
// several seconds before the error and its "Try again" button appear.
const LIST_RETRIES = 1;

// How long a page counts as fresh. The list also changes without the admin:
// anyone can sign up and another admin can block an account. So it is not kept
// for ever, but a short time keeps going back and forth between pages free.
const STALE_TIME_MS = 30_000;

// One page of the users list. `page` counts from 0. `search` is the trimmed
// term, "" for the whole list. A new page, page size or search is a new query: the pages already seen stay in the cache, so going back to one
// shows it at once.
export function useUsers(page: number, pageSize: number, search = '') {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [...USERS_LIST_QUERY_KEY, pageSize, search, page],
    queryFn: async () => {
      const result = await listUsers({
        offset: page * pageSize,
        limit: pageSize,
        search,
      });
      // listUsers reports failures as values; React Query needs a throw to
      // enter the error state.
      if (!result.ok) {
        throw new Error(`Users request failed (${result.reason})`);
      }
      // An empty page that is not the first one, with users still in the
      // total, means users were deleted since the other pages were read: their
      // totals are out of date. Mark them stale, so each is asked again when
      // the admin gets to it, instead of showing a wrong "Page X of Y".
      if (page > 0 && result.users.length === 0 && result.total > 0) {
        void queryClient.invalidateQueries({
          queryKey: USERS_LIST_QUERY_KEY,
          refetchType: 'none',
        });
      }
      return result;
    },
    staleTime: STALE_TIME_MS,
    // No polling, and a focus or a reconnect does not ask again: "Try again"
    // and a page that is not fresh anymore do.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (failureCount, error) =>
      !(error instanceof UnauthorizedError) && failureCount < LIST_RETRIES,
    // The old page stays on screen while the new one loads: the table does not
    // flash a loader and the buttons keep the focus.
    placeholderData: keepPreviousData,
  });

  return {
    users: query.data?.users ?? [],
    total: query.data?.total ?? 0,
    isPending: query.isPending,
    isError: query.isError,
    isPlaceholderData: query.isPlaceholderData,
    refetch: query.refetch,
  };
}
