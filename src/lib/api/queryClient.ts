import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import useServiceStatusStore from '@/stores/serviceStatusStore';
import { ServiceUnavailableError, UnauthorizedError } from './apiFetch';
import { handleUnauthorized } from './unauthorized';

const DEFAULT_RETRIES = 3;

// onError runs after the last retry, so a short 502 does not replace the app.
// The store is read with getState because this file lives outside React.
function handleServiceUnavailable(error: unknown) {
  if (error instanceof ServiceUnavailableError) {
    useServiceStatusStore.getState().markUnavailable();
  }
}

function handleError(error: unknown) {
  handleUnauthorized(error);
  handleServiceUnavailable(error);
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleError }),
  mutationCache: new MutationCache({ onError: handleError }),
  defaultOptions: {
    queries: {
      // Retrying a 401 cannot help: the session is gone.
      retry: (failureCount, error) =>
        !(error instanceof UnauthorizedError) && failureCount < DEFAULT_RETRIES,
    },
    mutations: {
      // By default React Query holds a mutation back while offline and sends it
      // when the network returns. The actions of the user (delete, save, logout)
      // must fail at once: sending them later, unseen, is worse than an error.
      networkMode: 'always',
    },
  },
});
