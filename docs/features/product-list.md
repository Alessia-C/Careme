# Product list

Lets a logged-in user see their own products on the home page, newest first, and narrow them down by text. The list is paginated with a "Load more" button and leaves out the note, which is only shown in the [product detail](product-detail.md).

|               |                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Status**    | In progress                                                                                                             |
| **Issue**     | [#63](https://github.com/Alessia-C/Careme/issues/63) (API), [#67](https://github.com/Alessia-C/Careme/issues/67) (page) |
| **Users**     | Logged-in user                                                                                                          |
| **Pages**     | `/` (see [`src/router.tsx`](../../src/router.tsx))                                                                      |
| **Endpoints** | [`GET /api/products`](../api/products-list.md)                                                                          |

## Behavior

### The page

- This is the home of the role `user`. An admin sees the admin home at `/` instead and never asks for products (see [Role-based home](role-based-home.md)).
- `/` has a visually hidden `h1` "Your products" in every state, because the design draws no title; the state headings (`h2`) sit below it. After the first load it shows the search field (named "Search products by name or brand") and an "Add" button on the same row (its accessible name is "Add product"), and the list. The button has a minimum width of 150px. While loading and in the first access state there is no toolbar: the first access state has its own "Add product" button. The document `<title>` is always "Your products – Careme".
- The list is a grid of cards: 1 column below 768px (mobile), 2 columns from 768px (tablet), 3 columns from 1024px (desktop). Each card shows the name, the category (Skincare or Makeup), a status badge (New, Used or Finished), the brand and two buttons, both `Button` with `size="large"` and `fullWidth` (as the "Load more" button and the state actions). The badge text is darker than in the Figma design so it reaches the 4.5:1 contrast of WCAG AA; the backgrounds are the design ones.
- "Detail" opens the read-only detail drawer of the product (see [Product detail](product-detail.md)); the chosen id is kept in `selectedProductId`.
- "Delete" opens the confirmation modal of [Product delete](product-delete.md). After a deletion the list is asked again and "Product deleted successfully" appears at the bottom left for 8 seconds.
- The user text (name, brand) is rendered as text by React.

### Pagination

- The page loads 12 products (a multiple of the 2 and 3 columns, so the last row is full; the API maximum is 20) with `useInfiniteQuery`.
- "Load more" appears while there are more products than the ones shown and adds the next 12 below. While it runs the button reads "Loading…" and is `aria-disabled` (not `disabled`, so it keeps the focus).
- A product created between two "Load more" can come in two pages: the list shows it once.
- If "Load more" fails, the products already shown stay and an error "We couldn’t load more products" appears above the button, which can be pressed again.

### Search

- The search field (placeholder "Search by name or brand") is applied on the product name and brand, ignoring the case. It searches when the user presses Enter, or 400 ms after the last key (`SEARCH_DEBOUNCE_MS` in `ProductSearch`), whichever comes first. The term is trimmed first.
- Clearing the field restores the full list without pressing Enter.
- While a new search loads, the previous list stays on screen (no loader, the field keeps the focus).
- When the term changes, the request still running for the previous term is cancelled (React Query passes an `AbortSignal` down to `fetch`); a cancelled request never shows an error.
- Before sending, the client rejects what the API would reject, with an inline error under the field and no request: a term with `%`, `_`, `\`, `*`, `"`, `,`, `(`, `)` or a NUL character shows "Search contains invalid characters"; a term longer than 100 characters shows "Search is too long (max 100 characters)". Typing again dismisses the error.

### States

The page picks one view from the request state (`getProductListView` in [`src/lib/products/productListView.ts`](../../src/lib/products/productListView.ts), called by `HomePage`): loading, error, first access, no results or the list. The first four are rendered by `ProductsEmptyState`, which maps each one to a `ContentState` with its title, text and action; the list, with "Load more" and its error, is rendered by `ProductListSection`.

- Loading (first load): a `ContentState` with a loader and the text "Loading products…" (separate from the loader shown while the session is restored).
- Error: a `ContentState` with a red alert "We couldn’t load your products" with "Please check your connection and try again." and a "Try again" button that repeats the request. The request is retried once automatically before the error is shown; a `401` is not retried (see [Session expiry](session-expiry.md)).
- First access (no products and no search): the `ContentState` "Add your product" with an "Add product" button, as described in [Add product](add-product.md).
- No results (a search with no matches): the `ContentState` "No product found" with the text "Try a different name or brand".
- A visually hidden `role="status"` region (`VisuallyHiddenStatus`) is always in the page, and only its text changes, because many screen readers do not announce a region that appears already filled. The text comes from `getProductListAnnouncement` (same file): "Loading products…" while a new search loads, "Showing N of M products" when the list is shown (after a search or a "Load more"), "No product found" in the no results state. It is empty while loading, on error and on first access: the `ContentState` of those views announces itself.
- No polling: the list is never read again by time, on window focus or on reconnect. It refreshes only when a product is added or deleted, on "Try again" and on a new search.
- After a product is added, the `['products']` queries are invalidated and the list refreshes (see [Add product](add-product.md)). After a product is deleted the list queries are invalidated too (see [Product delete](product-delete.md)).

### API contract

The client calls `GET /api/products` with `search` (only if not empty), `limit` and `offset`; it does not send `category`. The API answers `200` with `products` (one page) and `total` (all the matches). No match, or a page past the end, is `200` with an empty list. A body that is not a page is treated as an error.

## Business rules

- A user only sees their own products; the owner filter never comes from the request.
- Sorted by creation date, newest first; the id breaks the ties so pages stay stable.
- Page size: `limit` from 1 to 20, default 10; `offset` default 0. Out-of-range or non-numeric values are rejected with `400`, not corrected.
- `search` finds the text inside the `name` or inside the `brand` (both case insensitive). A blank search means no search.
- `search` cannot contain `%`, `_`, `\`, `*`, `"`, `,`, `(`, `)` or a NUL character: it is rejected with `400`.
- `category` is `skincare`, `makeup` or `all`; `all` and a missing value mean no filter.
- `total` counts the products that match `search` and `category`, not only the page.
- Each item has `id`, `name`, `brand`, `category`, `status` and `created_at`, without the `note`.

## Data

The page keeps the pages in the React Query cache under `['products', 'list', <search>]` ([`useProducts`](../../src/hooks/useProducts/useProducts.ts)). Reads `products` ([migration](../../supabase/migrations/20260926094137_create_products.sql)). The index `products_user_id_created_at_idx` on `(user_id, created_at desc)` serves the list ([migration](../../supabase/migrations/20261101120000_add_products_user_created_index.sql)). The text search cannot use it and scans only the rows of the user.

## Security and access

- Runs as the caller, so the RLS select policy applies (`auth.uid() = user_id` and an `active` profile), see [`20261018120000_harden_profiles_security.sql`](../../supabase/migrations/20261018120000_harden_profiles_security.sql). The query filters `user_id` as well: the API is the first line of defense, RLS the last.
- A `blocked` user gets `403` from `withAuth`.
- Nothing is written.

## Tests

- Unit tests (API): [`api/products/_routes/list.test.ts`](../../api/products/_routes/list.test.ts), [`shared/products.test.ts`](../../shared/products.test.ts)
- Wiring over HTTP: [`api/products/_app.test.ts`](../../api/products/_app.test.ts)
- Unit tests (UI):
  - [`src/pages/HomePage/HomePage.test.tsx`](../../src/pages/HomePage/HomePage.test.tsx)
  - [`src/hooks/useProducts/useProducts.test.tsx`](../../src/hooks/useProducts/useProducts.test.tsx)
  - [`src/lib/products/productsApi.test.ts`](../../src/lib/products/productsApi.test.ts)
  - [`src/lib/products/productSearch.test.ts`](../../src/lib/products/productSearch.test.ts)
  - [`src/lib/products/productListView.test.ts`](../../src/lib/products/productListView.test.ts)
  - [`src/pages/HomePage/components/ProductCard/ProductCard.test.tsx`](../../src/pages/HomePage/components/ProductCard/ProductCard.test.tsx)
  - [`src/pages/HomePage/components/ProductList/ProductList.test.tsx`](../../src/pages/HomePage/components/ProductList/ProductList.test.tsx)
  - [`src/pages/HomePage/components/ProductListSection/ProductListSection.test.tsx`](../../src/pages/HomePage/components/ProductListSection/ProductListSection.test.tsx)
  - [`src/pages/HomePage/components/ProductsEmptyState/ProductsEmptyState.test.tsx`](../../src/pages/HomePage/components/ProductsEmptyState/ProductsEmptyState.test.tsx)
  - [`src/pages/HomePage/components/ProductSearch/ProductSearch.test.tsx`](../../src/pages/HomePage/components/ProductSearch/ProductSearch.test.tsx)
  - [`src/components/SearchInput/SearchInput.test.tsx`](../../src/components/SearchInput/SearchInput.test.tsx)
  - [`src/components/VisuallyHiddenStatus/VisuallyHiddenStatus.test.tsx`](../../src/components/VisuallyHiddenStatus/VisuallyHiddenStatus.test.tsx)
  - [`src/components/Button/Button.test.tsx`](../../src/components/Button/Button.test.tsx) (`size="large"` and `fullWidth`)
  - [`src/components/ContentState/ContentState.test.tsx`](../../src/components/ContentState/ContentState.test.tsx)
  - [`src/components/VisuallyHidden/VisuallyHidden.test.tsx`](../../src/components/VisuallyHidden/VisuallyHidden.test.tsx) (the hidden `h1`)
- E2E tests: [`e2e/products-list.spec.ts`](../../e2e/products-list.spec.ts) (list, search with and without Enter, no match, forbidden characters, Load more, retry after an error)

## Open decisions

- Category filter: the API supports `category`, but the page has no filter (All, Skincare, Makeup, Reset Filter). It is out of scope for #67 and postponed.
- The Figma frame of the "No product found" state has the first-access text "Start by adding your first product to manage your catalog", which does not fit a search without results. The page uses "Try a different name or brand" instead; the design needs to confirm it.
- Badge colors: the Figma colors of the status badges do not reach the 4.5:1 contrast at 12px, so the text is darker. "Used" and "Finished" colors are not in the design; the page uses the gray and primary variants of its badges. The design needs to confirm them.
- Search: the field is disabled until the search issue. The search tests of the page and of the E2E spec come back with it.
- The Figma "Filter" component (search and category badges, three layouts) is for the postponed category filter.

## Changelog

| Date       | Change                                                                               | PR  |
| ---------- | ------------------------------------------------------------------------------------ | --- |
| 2026-11-01 | Initial implementation                                                               | TBD |
| 2026-11-01 | Home page list: cards, "Load more", search, states                                   | TBD |
| 2026-11-02 | Accessibility: badge contrast, search error and results announced, "Delete" disabled | TBD |
| 2026-11-02 | Page `<title>`, always-present status region, view logic moved to `src/lib`          | TBD |
| 2026-11-02 | "Detail" opens the detail drawer                                                     | TBD |
| 2026-11-02 | "Delete" enabled: opens the confirmation modal, list refreshed after a deletion      | TBD |
