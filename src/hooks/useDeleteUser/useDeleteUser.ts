import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  deleteUser,
  USERS_LIST_QUERY_KEY,
  userDetailKey,
} from '@/lib/users/usersApi';

// Deletes a user and brings the cache in line: the list is asked again and
// the cached detail is dropped, so a drawer that opens for the same id later
// never shows it. The failures are values, not errors (see useSubmit), and
// `reset` clears the last one.
export function useDeleteUser(onDeleted: () => void) {
  const queryClient = useQueryClient();
  const { mutate, isPending, data, reset } = useMutation({
    mutationFn: deleteUser,
    onSuccess: (result, id) => {
      if (!result.ok) {
        return;
      }
      queryClient.removeQueries({ queryKey: userDetailKey(id) });
      void queryClient.invalidateQueries({ queryKey: USERS_LIST_QUERY_KEY });
      onDeleted();
    },
  });

  const remove = (id: string) => {
    if (!isPending) {
      mutate(id);
    }
  };

  const errorReason = data && !data.ok ? data.reason : null;

  return { remove, isDeleting: isPending, errorReason, reset };
}
