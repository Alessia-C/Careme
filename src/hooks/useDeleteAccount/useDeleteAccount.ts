import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteAccount } from '../../lib/accountApi';
import { broadcastLogout } from '../../lib/logoutChannel';
import useAuthStore from '../../stores/authStore';
import { useEndSession } from '../useEndSession/useEndSession';

// Deletes the account and ends the session of this tab and of the other ones.
// The failures are values, as in useDeleteProduct, and `reset` clears the last
// one.
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  const endSession = useEndSession();
  const setRefreshPaused = useAuthStore((state) => state.setRefreshPaused);

  const { mutate, isPending, data, reset } = useMutation({
    // By default React Query holds a mutation back while offline and sends it
    // when the network returns: an irreversible action must fail at once.
    networkMode: 'always',
    mutationFn: async () => {
      // Once the account is gone, a request still on its way or a renewal of
      // the session is answered as an expired session, and the login page would
      // say that instead of confirming the deletion. Same steps as the password
      // change (see usePasswordEditor).
      const cancelled = new Set(
        queryClient
          .getQueryCache()
          .findAll({ fetchStatus: 'fetching' })
          .map((query) => query.queryHash),
      );
      await queryClient.cancelQueries();
      setRefreshPaused(true);
      try {
        const result = await deleteAccount();
        // Here and not in onSuccess: the session must be over before the pause
        // ends, so the renewal never restarts for a deleted account.
        if (result.ok) {
          endSession('account-deleted');
          broadcastLogout('account-deleted');
        }
        return result;
      } finally {
        setRefreshPaused(false);
        // After a failure the cancelled queries must not stay loading. After a
        // deletion the cache is empty, so this asks nothing.
        void queryClient.invalidateQueries({
          predicate: (query) => cancelled.has(query.queryHash),
        });
      }
    },
  });

  const remove = () => {
    if (!isPending) {
      mutate();
    }
  };

  const errorReason = data && !data.ok ? data.reason : null;

  return { remove, isDeleting: isPending, errorReason, reset };
}
