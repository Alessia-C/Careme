import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '@/router';
import type { Role } from '@shared/validation';
import useAuthStore from '@/stores/authStore';
import HomeRoute from './HomeRoute';

const sessionUser = (role: Role) => ({
  id: 'user-1',
  email: 'jane@example.com',
  role,
  first_name: 'Jane',
  last_name: 'Doe',
});

// Answers each endpoint the way the API does, so a reload (GET /api/auth/me)
// and a login (POST /api/auth/login) can both be exercised.
const mockApi = (role: Role) => {
  const fetchMock = vi.fn((input: string) => {
    if (input === '/api/auth/me') {
      return Promise.resolve(
        Response.json({ user: sessionUser(role), expires_at: 4102444800 }),
      );
    }
    if (input === '/api/auth/login') {
      return Promise.resolve(
        Response.json({
          message: 'Login successful',
          user: sessionUser(role),
          expires_at: 4102444800,
        }),
      );
    }
    if (input.startsWith('/api/users')) {
      return Promise.resolve(Response.json({ users: [], total: 0 }));
    }
    return Promise.resolve(Response.json({ products: [], total: 0 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const productRequests = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url]) => url.startsWith('/api/products'));

const adminHeading = () =>
  screen.queryByRole('heading', { name: 'Users list' });

function renderHomeRoute() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider
        router={createMemoryRouter([{ path: '/', element: <HomeRoute /> }])}
      />
    </QueryClientProvider>,
  );
}

function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  useAuthStore.setState({ user: null, role: null, restoreStatus: 'pending' });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HomeRoute', () => {
  const user = { id: 'u', email: 'a@b.c', firstName: 'A', lastName: 'B' };

  it('shows the admin home to an admin, without asking for products', () => {
    const fetchMock = mockApi('admin');
    useAuthStore.getState().setSession(user, 'admin');
    renderHomeRoute();

    expect(adminHeading()).toBeInTheDocument();
    expect(productRequests(fetchMock)).toHaveLength(0);
  });

  it('shows the product list to a user, without the admin home', async () => {
    const fetchMock = mockApi('user');
    useAuthStore.getState().setSession(user, 'user');
    renderHomeRoute();

    expect(adminHeading()).toBeNull();
    await screen.findAllByRole('button', { name: /add product/i });
    expect(productRequests(fetchMock).length).toBeGreaterThan(0);
  });

  it('shows nothing and asks for nothing when the role is not known', () => {
    const fetchMock = mockApi('user');
    renderHomeRoute();

    expect(adminHeading()).toBeNull();
    expect(screen.queryByText('Your products')).toBeNull();
    expect(productRequests(fetchMock)).toHaveLength(0);
  });

  it('does not show the product list to an admin who signs out', async () => {
    const fetchMock = mockApi('admin');
    useAuthStore.getState().setSession(user, 'admin');
    renderHomeRoute();

    act(() => useAuthStore.getState().clearSession());
    // Requests start in an effect: wait a tick so a briefly mounted product
    // list would have sent its request before the count.
    await act(async () => {});

    expect(adminHeading()).toBeNull();
    expect(screen.queryByText('Your products')).toBeNull();
    expect(productRequests(fetchMock)).toHaveLength(0);
  });
});

describe('the home page after a reload', () => {
  it('is the admin home for an admin', async () => {
    const fetchMock = mockApi('admin');
    const router = renderApp('/');

    expect(
      await screen.findByRole('heading', { name: 'Users list' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(productRequests(fetchMock)).toHaveLength(0);
  });

  it('is the product list for a user', async () => {
    const fetchMock = mockApi('user');
    renderApp('/');

    await screen.findAllByRole('button', { name: /add product/i });
    expect(adminHeading()).toBeNull();
    expect(productRequests(fetchMock).length).toBeGreaterThan(0);
  });

  it('is not shown to someone without a session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 401 }))),
    );
    const router = renderApp('/');

    expect(
      await screen.findByText('Sign in to your account'),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(adminHeading()).toBeNull();
  });
});

describe('the home page after a login', () => {
  async function signIn() {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email*'), 'jane@example.com');
    await user.type(screen.getByLabelText('Password*'), 'any-password');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
  }

  it('is the admin home for an admin', async () => {
    const fetchMock = mockApi('admin');
    // The reload check finds no session, so the login form is shown.
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(new Response(null, { status: 401 })),
    );
    const router = renderApp('/login');
    await signIn();

    expect(
      await screen.findByRole('heading', { name: 'Users list' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(productRequests(fetchMock)).toHaveLength(0);
  });

  it('is the product list for a user', async () => {
    const fetchMock = mockApi('user');
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(new Response(null, { status: 401 })),
    );
    renderApp('/login');
    await signIn();

    await screen.findAllByRole('button', { name: /add product/i });
    expect(adminHeading()).toBeNull();
  });
});
