import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAuthenticated } from '@/lib/auth/auth';
import useAuthStore from './stores/authStore';
import { routes } from './router';

vi.mock('@/lib/auth/auth', () => ({ isAuthenticated: vi.fn() }));

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe('routes', () => {
  beforeEach(() => {
    vi.mocked(isAuthenticated).mockReturnValue(false);
    // The session restore has its own tests (SessionRestore.test.tsx).
    // The home page depends on the role, which the mocked session lacks.
    useAuthStore.setState({ restoreStatus: 'restored', role: 'user' });
    // The home page asks for the list of products: an empty one shows its
    // first access heading. Without the stub the request would leave the test.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({ products: [], total: 0 }))),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    useAuthStore.setState({ role: null });
  });

  it('redirects to /login keeping the destination when unauthenticated', () => {
    const router = renderAt('/');

    expect(screen.getByText('Sign in to your account')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe('?next=%2F');
  });

  it.each([
    ['/forgot-password', 'Forgot password'],
    ['/reset-password', 'Reset Password'],
  ])('serves the public page at %s without a session', (path, heading) => {
    const router = renderAt(path);

    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(path);
  });

  it('renders the protected page when authenticated', async () => {
    vi.mocked(isAuthenticated).mockReturnValue(true);
    renderAt('/');

    expect(
      await screen.findByRole('heading', { name: 'Add your product' }),
    ).toBeInTheDocument();
  });

  it('redirects an authenticated user from /login to the homepage', () => {
    vi.mocked(isAuthenticated).mockReturnValue(true);
    const router = renderAt('/login');

    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByText('Sign in to your account')).toBeNull();
  });

  it('shows the app header on protected pages', () => {
    vi.mocked(isAuthenticated).mockReturnValue(true);
    renderAt('/');

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logout' })).toBeInTheDocument();
  });

  it.each([
    ['/login', 'Sign in to your account'],
    ['/signup', 'Create your account'],
  ])('serves %s without authentication', (path, heading) => {
    renderAt(path);

    expect(screen.getByText(heading)).toBeInTheDocument();
  });

  it.each([
    ['/login', 'Login – Careme'],
    ['/signup', 'Sign up – Careme'],
  ])('sets the document title on %s', (path, title) => {
    renderAt(path);

    expect(document.title).toBe(title);
  });
});
