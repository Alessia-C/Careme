import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRODUCTS_PAGE_SIZE } from '../../hooks/useProducts/useProducts';
import HomePage from './HomePage';
import { FEEDBACK_AUTO_CLOSE_MS } from '../../lib/feedbackMessages';

const makeProducts = (count: number, start = 0) =>
  Array.from({ length: count }, (_, index) => ({
    id: `p${start + index}`,
    name: `Product ${start + index}`,
    brand: 'MAC',
    category: index % 2 === 0 ? 'makeup' : 'skincare',
    status: 'new',
  }));

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

// Answers every GET /api/products with what `answer` returns for its URL.
const mockProductsApi = (answer: (url: URL) => Response) => {
  const fetchMock = vi.fn((input: string) =>
    Promise.resolve(answer(new URL(input, 'http://localhost'))),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const mockProducts = (products: unknown[], total = products.length) =>
  mockProductsApi(() => jsonResponse({ products, total }));

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider
        router={createMemoryRouter([{ path: '/', element: <HomePage /> }])}
      />
    </QueryClientProvider>,
  );

// The page has two drawers, in this order: Add product and the product detail.
// A closed <dialog> has no accessible name, so they are told apart by position.
const getDialogs = () => screen.getAllByRole('dialog', { hidden: true });
const getDrawer = () => getDialogs()[0];
const getDetailDrawer = () => getDialogs()[1];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HomePage: loading', () => {
  it('announces the loading state', () => {
    mockProductsApi(() => jsonResponse({ products: [], total: 0 }));
    renderPage();

    // The loading state announces itself: the page's own live region is empty.
    expect(screen.getByText('Loading products…')).toHaveAttribute(
      'role',
      'status',
    );
    // The page title is there from the start, for assistive technology.
    expect(
      screen.getByRole('heading', { level: 1, name: 'Your products' }),
    ).toBeInTheDocument();
  });

  it('keeps its own live region in the page, empty', () => {
    mockProductsApi(() => jsonResponse({ products: [], total: 0 }));
    renderPage();

    const regions = screen.getAllByRole('status');
    expect(regions.filter((region) => region.textContent === '')).toHaveLength(
      1,
    );
  });
});

describe('HomePage: document title', () => {
  it('names the page', async () => {
    mockProducts([]);
    renderPage();

    await waitFor(() => expect(document.title).toBe('Your products – Careme'));
  });
});

describe('HomePage: first access', () => {
  it('invites the user to add the first product', async () => {
    mockProducts([]);
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Add your product' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Your products' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Start by adding your first product to manage your catalog',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('search')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('keeps the drawer closed at first', async () => {
    mockProducts([]);
    renderPage();
    await screen.findByRole('heading', { name: 'Add your product' });

    expect(getDrawer()).not.toHaveAttribute('open');
  });

  it('opens the drawer from the Add product button', async () => {
    mockProducts([]);
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Add product' }),
    );

    expect(getDrawer()).toHaveAttribute('open');
    expect(
      screen.getByRole('dialog', { name: 'Add Product' }),
    ).toBeInTheDocument();
  });

  it('closes the drawer from Cancel', async () => {
    mockProducts([]);
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Add product' }),
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(getDrawer()).not.toHaveAttribute('open');
  });

  it('starts from an empty form every time the drawer opens', async () => {
    mockProducts([]);
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Add product' }),
    );
    await user.type(screen.getByLabelText('Name*'), 'Eye Palette');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Add product' }));

    expect(screen.getByLabelText('Name*')).toHaveValue('');
  });
});

describe('HomePage: product list', () => {
  it('shows every product with name, category, status and brand', async () => {
    mockProducts([
      {
        id: 'p1',
        name: 'Eye Palette',
        brand: 'MAC',
        category: 'makeup',
        status: 'new',
      },
      {
        id: 'p2',
        name: 'Serum',
        brand: 'Cerave',
        category: 'skincare',
        status: 'used',
      },
    ]);
    renderPage();

    const list = await screen.findByRole('list', { name: 'Products' });
    const [first, second] = within(list).getAllByRole('article');
    expect(within(first).getByText('Eye Palette')).toBeInTheDocument();
    expect(within(first).getByText('MAC - Makeup')).toBeInTheDocument();
    expect(within(first).getByText('New')).toBeInTheDocument();
    expect(within(second).getByText('Serum')).toBeInTheDocument();
    expect(within(second).getByText('Cerave - Skincare')).toBeInTheDocument();
    expect(within(second).getByText('Used')).toBeInTheDocument();
  });

  it('shows the search and the Add button on one row, with a hidden title', async () => {
    mockProducts(makeProducts(1));
    renderPage();

    await screen.findByRole('list', { name: 'Products' });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Your products' }),
    ).toBeInTheDocument();
    const search = screen.getByRole('search');
    const addButton = screen.getByRole('button', { name: 'Add product' });
    // The visible text is "Add"; the accessible name keeps the product.
    expect(addButton).toHaveTextContent(/^Add$/);
    // The button is wrapped to get its minimum width: the toolbar is above it.
    expect(addButton.parentElement?.parentElement).toBe(search.parentElement);
  });

  it('announces how many products are shown', async () => {
    mockProducts(makeProducts(3));
    renderPage();

    expect(await screen.findByText('Showing 3 of 3 products')).toHaveAttribute(
      'role',
      'status',
    );
  });

  it('opens the drawer from the Add product button of the header', async () => {
    mockProducts(makeProducts(1));
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Add product' }),
    );

    expect(getDrawer()).toHaveAttribute('open');
  });

  it('asks the first page with the page size', async () => {
    const fetchMock = mockProducts(makeProducts(1));
    renderPage();
    await screen.findByRole('list', { name: 'Products' });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/products?offset=0&limit=${PRODUCTS_PAGE_SIZE}`,
      { signal: expect.any(AbortSignal) },
    );
  });

  it('has no Load more button when everything is shown', async () => {
    mockProducts(makeProducts(3));
    renderPage();
    await screen.findByRole('list', { name: 'Products' });

    expect(
      screen.queryByRole('button', { name: 'Load more' }),
    ).not.toBeInTheDocument();
  });

  it('loads the next page from Load more', async () => {
    const total = PRODUCTS_PAGE_SIZE + 2;
    mockProductsApi((url) =>
      url.searchParams.get('offset') === '0'
        ? jsonResponse({ products: makeProducts(PRODUCTS_PAGE_SIZE), total })
        : jsonResponse({
            products: makeProducts(2, PRODUCTS_PAGE_SIZE),
            total,
          }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Load more' }));

    expect(await screen.findAllByRole('article')).toHaveLength(total);
    expect(
      screen.queryByRole('button', { name: 'Load more' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      `Showing ${total} of ${total} products`,
    );
  });

  it('keeps the products shown when Load more fails, and retries', async () => {
    let failNextPage = true;
    mockProductsApi((url) => {
      if (url.searchParams.get('offset') === '0') {
        return jsonResponse({
          products: makeProducts(PRODUCTS_PAGE_SIZE),
          total: PRODUCTS_PAGE_SIZE + 1,
        });
      }
      if (failNextPage) {
        return new Response(null, { status: 500 });
      }
      return jsonResponse({
        products: makeProducts(1, PRODUCTS_PAGE_SIZE),
        total: PRODUCTS_PAGE_SIZE + 1,
      });
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Load more' }));

    expect(
      await screen.findByText('We couldn’t load more products', undefined, {
        timeout: 3000,
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(PRODUCTS_PAGE_SIZE);

    failNextPage = false;
    await user.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findAllByRole('article')).toHaveLength(
      PRODUCTS_PAGE_SIZE + 1,
    );
  });
});

describe('HomePage: products limit', () => {
  const limitHint =
    'You have reached the limit of 50 products. Delete one to add another.';

  it('keeps Add enabled under the limit', async () => {
    mockProducts(makeProducts(12), 49);
    renderPage();

    const addButton = await screen.findByRole('button', {
      name: 'Add product',
    });

    expect(addButton).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText(limitHint)).not.toBeInTheDocument();
  });

  it('disables Add, explains why and ignores the click at the limit', async () => {
    mockProducts(makeProducts(12), 50);
    const user = userEvent.setup();
    renderPage();

    const addButton = await screen.findByRole('button', {
      name: 'Add product',
    });
    await user.click(addButton);

    expect(addButton).toHaveAttribute('aria-disabled', 'true');
    expect(addButton).toHaveAccessibleDescription(limitHint);
    expect(screen.getByText(limitHint)).toBeInTheDocument();
    expect(getDrawer()).not.toHaveAttribute('open');
  });

  it('announces the limit in the live region of the page', async () => {
    mockProducts(makeProducts(12), 50);
    renderPage();
    await screen.findAllByRole('article');

    const regions = screen.getAllByRole('status');
    expect(
      regions.some((region) => region.textContent?.includes(limitHint)),
    ).toBe(true);
  });

  it('keeps Add disabled while searching, using the total of all products', async () => {
    const fetchMock = mockProductsApi((url) => {
      const isSearch = url.searchParams.has('search');
      const isCount = url.searchParams.get('limit') === '1';
      if (isSearch) {
        return jsonResponse({ products: makeProducts(1), total: 1 });
      }
      return jsonResponse({
        products: makeProducts(isCount ? 1 : 12),
        total: 50,
      });
    });
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByRole('article');

    await user.type(
      screen.getByRole('searchbox', {
        name: 'Search products by name or brand',
      }),
      'Product 1{Enter}',
    );

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Add product' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(fetchMock).toHaveBeenCalledWith('/api/products?offset=0&limit=1', {
      signal: expect.any(AbortSignal),
    });
  });

  it('enables Add again after a product is deleted', async () => {
    let total = 50;
    const fetchMock = vi.fn((input: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        total -= 1;
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(
        jsonResponse({ products: makeProducts(12), total }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Delete Product 0' }),
    );
    await user.click(
      within(
        await screen.findByRole('alertdialog', { name: 'Delete product' }),
      ).getByRole('button', { name: 'Delete' }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Add product' }),
      ).not.toHaveAttribute('aria-disabled', 'true'),
    );
  });
});

describe('HomePage: search', () => {
  // Answers by the search term, like the API: no term, every product.
  const mockSearchApi = () =>
    mockProductsApi((url) => {
      const term = url.searchParams.get('search');
      const products = makeProducts(3).filter(
        (product) => !term || product.name.includes(term),
      );
      return jsonResponse({ products, total: products.length });
    });

  const getSearchbox = () =>
    screen.getByRole('searchbox', { name: 'Search products by name or brand' });

  it('enables the search field', async () => {
    mockProducts(makeProducts(3));
    renderPage();
    await screen.findAllByRole('article');

    expect(getSearchbox()).toBeEnabled();
  });

  it('filters the list on Enter, with the term trimmed', async () => {
    const fetchMock = mockSearchApi();
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByRole('article');

    await user.type(getSearchbox(), '  Product 1  {Enter}');

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1));
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/products?offset=0&limit=${PRODUCTS_PAGE_SIZE}&search=Product+1`,
      { signal: expect.any(AbortSignal) },
    );
  });

  it('filters the list after a pause in typing, without Enter', async () => {
    const fetchMock = mockSearchApi();
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByRole('article');

    await user.type(getSearchbox(), 'Product 1');

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1));
    // One request for the whole term: none for the keys in between.
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes('search=')),
    ).toHaveLength(1);
  });

  it('restores the full list when the field is cleared', async () => {
    mockSearchApi();
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByRole('article');
    await user.type(getSearchbox(), 'Product 1{Enter}');
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1));

    await user.clear(getSearchbox());

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
  });

  it('shows an error and sends no request for a term the API rejects', async () => {
    const fetchMock = mockSearchApi();
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByRole('article');
    fetchMock.mockClear();

    await user.type(getSearchbox(), '50%{Enter}');

    expect(getSearchbox()).toBeInvalid();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Search contains invalid characters',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the field and the Add button when nothing matches', async () => {
    mockSearchApi();
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByRole('article');

    await user.type(getSearchbox(), 'zzz{Enter}');

    expect(
      await screen.findByRole('heading', { name: 'No product found' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Try a different name or brand'),
    ).toBeInTheDocument();
    expect(getSearchbox()).toHaveValue('zzz');
    expect(
      screen.getByRole('button', { name: 'Add product' }),
    ).toBeInTheDocument();
  });

  it('keeps the previous list while a new search loads', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        const url = new URL(input, 'http://localhost');
        if (url.searchParams.get('search')) {
          await gate;
          return jsonResponse({ products: makeProducts(1), total: 1 });
        }
        return jsonResponse({ products: makeProducts(3), total: 3 });
      }),
    );
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByRole('article');

    await user.type(getSearchbox(), 'Product 1{Enter}');

    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Loading products…');
    release();
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1));
  });
});

describe('HomePage: errors', () => {
  it('shows the error and retries from Try again', async () => {
    let fail = true;
    const fetchMock = mockProductsApi(() =>
      fail
        ? new Response(null, { status: 500 })
        : jsonResponse({ products: makeProducts(2), total: 2 }),
    );
    const user = userEvent.setup();
    renderPage();

    expect(
      await screen.findByRole('alert', { name: '' }, { timeout: 3000 }),
    ).toHaveTextContent('We couldn’t load your products');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    fetchMock.mockClear();

    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findAllByRole('article')).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalled();
  });

  it('shows the error for a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    renderPage();

    expect(
      await screen.findByRole('alert', undefined, { timeout: 3000 }),
    ).toHaveTextContent('We couldn’t load your products');
  });
});

describe('HomePage: product detail', () => {
  const list = [
    {
      id: 'p1',
      name: 'Eye Palette',
      brand: 'MAC',
      category: 'makeup',
      status: 'new',
    },
    {
      id: 'p2',
      name: 'Serum',
      brand: 'Cerave',
      category: 'skincare',
      status: 'used',
    },
  ];

  // The list answers /api/products, the detail answers /api/products/:id.
  const mockDetailApi = () =>
    mockProductsApi(({ pathname }) => {
      const product = list.find(({ id }) => pathname === `/api/products/${id}`);
      return product
        ? jsonResponse({
            product: { ...product, note: `Note of ${product.id}` },
          })
        : jsonResponse({ products: list, total: list.length });
    });

  it('keeps the detail drawer closed at first', async () => {
    mockDetailApi();
    renderPage();
    await screen.findByRole('list', { name: 'Products' });

    expect(getDetailDrawer()).not.toHaveAttribute('open');
  });

  it('opens the detail of the product from its Detail button', async () => {
    mockDetailApi();
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Detail Serum' }),
    );

    expect(
      await screen.findByRole('dialog', { name: 'Serum' }),
    ).toHaveAccessibleDescription('Cerave');
    expect(await screen.findByText('Note of p2')).toBeInTheDocument();
  });

  it('closes the detail from the close button', async () => {
    mockDetailApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Detail Eye Palette' }),
    );
    await screen.findByRole('dialog', { name: 'Eye Palette' });

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(getDetailDrawer()).not.toHaveAttribute('open');
  });

  it('shows another product when its Detail button is used next', async () => {
    mockDetailApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Detail Eye Palette' }),
    );
    await screen.findByRole('dialog', { name: 'Eye Palette' });
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: 'Detail Serum' }));

    expect(
      await screen.findByRole('dialog', { name: 'Serum' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Note of p2')).toBeInTheDocument();
  });

  it('shows the product at once, without asking, when the detail opens again soon', async () => {
    const fetchMock = mockDetailApi();
    const detailRequests = () =>
      fetchMock.mock.calls.filter(([url]) => url === '/api/products/p1').length;
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Detail Eye Palette' }),
    );
    await screen.findByRole('dialog', { name: 'Eye Palette' });
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(
      screen.getByRole('button', { name: 'Detail Eye Palette' }),
    );

    expect(screen.getByRole('dialog', { name: 'Eye Palette' })).toBeVisible();
    expect(detailRequests()).toBe(1);
  });

  it('does not open the Add product drawer with the detail', async () => {
    mockDetailApi();
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Detail Eye Palette' }),
    );

    expect(getDrawer()).not.toHaveAttribute('open');
  });
});

describe('HomePage: delete product', () => {
  const initialList = [
    {
      id: 'p1',
      name: 'Eye Palette',
      brand: 'MAC',
      category: 'makeup',
      status: 'new',
    },
    {
      id: 'p2',
      name: 'Serum',
      brand: 'Cerave',
      category: 'skincare',
      status: 'used',
    },
  ];

  // The list drops the deleted products, like the API after a DELETE. Each
  // DELETE answers with the next of `deleteResponses`, 204 when none is left.
  const mockDeleteApi = (...deleteResponses: Response[]) => {
    const deleted = new Set<string>();
    const remaining = [...deleteResponses];
    const fetchMock = vi.fn((input: string, init?: RequestInit) => {
      const { pathname } = new URL(input, 'http://localhost');
      if (init?.method === 'DELETE') {
        const response =
          remaining.shift() ?? new Response(null, { status: 204 });
        if (response.ok) {
          deleted.add(pathname.split('/').pop() ?? '');
        }
        return Promise.resolve(response);
      }
      const detail = initialList.find(({ id }) => pathname.endsWith(id));
      if (detail) {
        return Promise.resolve(
          jsonResponse({ product: { ...detail, note: 'A note' } }),
        );
      }
      const products = initialList.filter(({ id }) => !deleted.has(id));
      return Promise.resolve(
        jsonResponse({ products, total: products.length }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  const deleteCalls = (fetchMock: ReturnType<typeof mockDeleteApi>) =>
    fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');

  const findConfirmModal = () =>
    screen.findByRole('alertdialog', { name: 'Delete product' });

  it('asks to confirm before deleting from the list', async () => {
    const fetchMock = mockDeleteApi();
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Delete Serum' }),
    );

    const modal = await findConfirmModal();
    expect(
      within(modal).getByText('Are you sure you want to remove this product?'),
    ).toBeInTheDocument();
    expect(deleteCalls(fetchMock)).toHaveLength(0);
  });

  it('deletes the product, refreshes the list and shows the message', async () => {
    const fetchMock = mockDeleteApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Delete Serum' }),
    );

    await user.click(
      within(await findConfirmModal()).getByRole('button', { name: 'Delete' }),
    );

    expect(
      await screen.findByText('Product deleted successfully'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Delete Serum' }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('button', { name: 'Delete Eye Palette' }),
    ).toBeInTheDocument();
    expect(deleteCalls(fetchMock)).toEqual([
      ['/api/products/p2', { method: 'DELETE' }],
    ]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('moves the focus to the page after deleting', async () => {
    mockDeleteApi();
    const user = userEvent.setup();
    const { container } = renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Delete Serum' }),
    );

    await user.click(
      within(await findConfirmModal()).getByRole('button', { name: 'Delete' }),
    );

    await screen.findByText('Product deleted successfully');
    expect(container.firstElementChild).toHaveFocus();
  });

  it('keeps the product when the user cancels', async () => {
    const fetchMock = mockDeleteApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Delete Serum' }),
    );

    await user.click(
      within(await findConfirmModal()).getByRole('button', { name: 'Cancel' }),
    );

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete Serum' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Product deleted successfully')).toBeNull();
    expect(deleteCalls(fetchMock)).toHaveLength(0);
  });

  it('keeps the modal open on a failure and deletes on "Try again"', async () => {
    const fetchMock = mockDeleteApi(new Response(null, { status: 500 }));
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Delete Serum' }),
    );
    const modal = await findConfirmModal();
    await user.click(within(modal).getByRole('button', { name: 'Delete' }));

    expect(await within(modal).findByRole('alert')).toHaveTextContent(
      'We couldn’t delete the product. Please try again.',
    );
    expect(screen.queryByText('Product deleted successfully')).toBeNull();

    await user.click(within(modal).getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByText('Product deleted successfully'),
    ).toBeInTheDocument();
    expect(deleteCalls(fetchMock)).toHaveLength(2);
  });

  it('does not show a failure again after the user cancels', async () => {
    mockDeleteApi(new Response(null, { status: 500 }));
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Delete Serum' }),
    );
    const modal = await findConfirmModal();
    await user.click(within(modal).getByRole('button', { name: 'Delete' }));
    await within(modal).findByRole('alert');
    await user.click(within(modal).getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Delete Serum' }));

    expect(
      within(await findConfirmModal()).queryByRole('alert'),
    ).not.toBeInTheDocument();
    expect(
      within(await findConfirmModal()).getByRole('button', { name: 'Delete' }),
    ).toBeInTheDocument();
  });

  it('treats a product that is already gone as deleted', async () => {
    mockDeleteApi(new Response(null, { status: 404 }));
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Delete Serum' }),
    );

    await user.click(
      within(await findConfirmModal()).getByRole('button', { name: 'Delete' }),
    );

    expect(
      await screen.findByText('Product deleted successfully'),
    ).toBeInTheDocument();
  });

  it('opens the confirmation over the detail drawer and closes both', async () => {
    mockDeleteApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Detail Serum' }),
    );
    const drawer = await screen.findByRole('dialog', { name: 'Serum' });
    await user.click(
      await within(drawer).findByRole('button', { name: 'Delete' }),
    );

    const modal = await findConfirmModal();
    expect(drawer).toHaveAttribute('open');
    await user.click(within(modal).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Product deleted successfully'),
    ).toBeInTheDocument();
    expect(getDetailDrawer()).not.toHaveAttribute('open');
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Detail Serum' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('keeps the detail drawer open when the user cancels', async () => {
    mockDeleteApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Detail Serum' }),
    );
    const drawer = await screen.findByRole('dialog', { name: 'Serum' });
    await user.click(
      await within(drawer).findByRole('button', { name: 'Delete' }),
    );

    await user.click(
      within(await findConfirmModal()).getByRole('button', { name: 'Cancel' }),
    );

    expect(drawer).toHaveAttribute('open');
  });

  it('shows the empty state after deleting the last product', async () => {
    mockDeleteApi();
    const user = userEvent.setup();
    renderPage();
    for (const name of ['Serum', 'Eye Palette']) {
      await user.click(
        await screen.findByRole('button', { name: `Delete ${name}` }),
      );
      await user.click(
        within(await findConfirmModal()).getByRole('button', {
          name: 'Delete',
        }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: `Delete ${name}` }),
        ).not.toBeInTheDocument(),
      );
    }

    expect(screen.queryByRole('list', { name: 'Products' })).toBeNull();
    expect(
      screen.getByText('Product deleted successfully'),
    ).toBeInTheDocument();
  });

  it('hides the message after 8 seconds, not before', async () => {
    // Real time keeps running, so the requests and the user events still
    // finish; the 8 seconds are moved by hand.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mockDeleteApi();
      const user = userEvent.setup({
        advanceTimers: vi.advanceTimersByTime,
      });
      renderPage();
      await user.click(
        await screen.findByRole('button', { name: 'Delete Serum' }),
      );
      await user.click(
        within(await findConfirmModal()).getByRole('button', {
          name: 'Delete',
        }),
      );
      await screen.findByText('Product deleted successfully');

      act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS - 1000));
      expect(
        screen.getByText('Product deleted successfully'),
      ).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(1000));
      expect(
        screen.queryByText('Product deleted successfully'),
      ).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
