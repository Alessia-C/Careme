import { skipToken, useQuery } from '@tanstack/react-query';
import { UnauthorizedError } from '@/lib/api/apiFetch';
import { getUser, userDetailKey } from '@/lib/users/usersApi';

// The default is 3 retries with backoff, which would keep the admin waiting
// before the error and its "Try again" button appear.
const DETAIL_RETRIES = 1;

// The user can change from another tab or another admin, so it is not kept for
// ever. Within this time a drawer that opens again shows the cached user
// without asking; after it, the cached user is shown and asked again.
const DETAIL_STALE_TIME_MS = 30_000;

// The user is not there (deleted, not a valid id). Asking again gives the same
// answer, so it is not retried.
class UserNotFoundError extends Error {
  constructor() {
    super('User not found');
    this.name = 'UserNotFoundError';
  }
}

// One user, for the detail drawer. A null id asks for nothing.
export function useUser(id: string | null) {
  const query = useQuery({
    queryKey: userDetailKey(id),
    queryFn:
      id === null
        ? skipToken
        : async () => {
            const result = await getUser(id);
            // getUser reports failures as values; React Query needs a throw to
            // enter the error state.
            if (!result.ok) {
              throw result.reason === 'not-found'
                ? new UserNotFoundError()
                : new Error(`User request failed (${result.reason})`);
            }
            return result.user;
          },
    staleTime: DETAIL_STALE_TIME_MS,
    // Focus and reconnect do not ask: the drawer is open for a short time.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (failureCount, error) =>
      !(error instanceof UnauthorizedError) &&
      !(error instanceof UserNotFoundError) &&
      failureCount < DETAIL_RETRIES,
  });

  return {
    user: query.data,
    isPending: query.isPending,
    isError: query.isError,
    isNotFound: query.error instanceof UserNotFoundError,
    refetch: query.refetch,
  };
}
