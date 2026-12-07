import { useQuery } from '@tanstack/react-query';
import { UnauthorizedError } from '@/lib/api/apiFetch';
import { ACCOUNT_QUERY_KEY, getAccount } from '@/lib/account/accountApi';

// The default is 3 retries with backoff, which would keep the user waiting
// before the error state appears.
const ACCOUNT_RETRIES = 1;

// The profile changes only from here (or from another tab): within this time a
// drawer that opens again shows the cached account without asking.
const ACCOUNT_STALE_TIME_MS = 30_000;

// The profile of the logged-in user, for the profile drawer. It is asked only
// while `isEnabled`: the drawer is in every page but is opened rarely.
export function useAccount(isEnabled: boolean) {
  const query = useQuery({
    queryKey: ACCOUNT_QUERY_KEY,
    queryFn: async () => {
      const result = await getAccount();
      // getAccount reports failures as values; React Query needs a throw to
      // enter the error state.
      if (!result.ok) {
        throw new Error(`Account request failed (${result.reason})`);
      }
      return result.account;
    },
    enabled: isEnabled,
    staleTime: ACCOUNT_STALE_TIME_MS,
    // Focus and reconnect do not ask: the drawer is open for a short time.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    // An ended session does not come back by asking again.
    retry: (failureCount, error) =>
      !(error instanceof UnauthorizedError) && failureCount < ACCOUNT_RETRIES,
  });

  return {
    account: query.data,
    isPending: query.isPending,
    isError: query.isError,
  };
}
