import { useQuery } from '@tanstack/react-query';
import { UnauthorizedError } from '@/lib/api/apiFetch';
import {
  listProducts,
  PRODUCTS_LIST_QUERY_KEY,
} from '@/lib/products/productsApi';

// How many products the user has in all, whatever the search. The list answers
// with the total of the search, so while the user searches the page asks for
// the unfiltered total with a page of one product. The key starts with the
// list one, so creating or deleting a product refreshes it too; its last
// element is an object, which no search term (a string) can equal.
export function useProductsCount(enabled: boolean) {
  const { data } = useQuery({
    queryKey: [...PRODUCTS_LIST_QUERY_KEY, { count: true }],
    queryFn: async ({ signal }) => {
      const result = await listProducts(
        { search: '', offset: 0, limit: 1 },
        signal,
      );
      // Failures are values; React Query needs a throw to enter the error
      // state.
      if (!result.ok) {
        throw new Error(`Products count request failed (${result.reason})`);
      }
      return result.total;
    },
    enabled,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (failureCount, error) =>
      !(error instanceof UnauthorizedError) && failureCount < 1,
  });

  // Unknown (not loaded or failed) counts as "under the limit": the API still
  // refuses the 51st product, so the worst case is a 409 in the drawer.
  return data ?? null;
}
