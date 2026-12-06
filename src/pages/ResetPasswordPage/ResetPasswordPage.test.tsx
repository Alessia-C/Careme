import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  createBrowserRouter,
  RouterProvider,
  type DataRouter,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PASSWORD_POLICY_MESSAGE,
  SAME_PASSWORD_MESSAGE,
} from '../../../shared/validation';
import useAuthStore from '../../stores/authStore';
import { PASSWORD_RESET_STATE } from '../../lib/passwordResetState';
import ResetPasswordPage from './ResetPasswordPage';

const VALID_PASSWORD = 'NewValid123!';
const LINK_HASH =
  '#access_token=access-abc&refresh_token=refresh-xyz&type=recovery';

// The page reads and cleans window.location, so the tests use a browser router
// on the real address bar.
let router: DataRouter | null = null;

function renderAt(path: string) {
  window.history.replaceState(null, '', path);
  router = createBrowserRouter([
    { path: '/reset-password', element: <ResetPasswordPage /> },
    { path: '/forgot-password', element: <p>forgot page</p> },
    { path: '/login', element: <p>login page</p> },
    { path: '/', element: <p>home page</p> },
  ]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const mockFetch = (response: Response | Error) => {
  const fetchMock = vi.fn(() =>
    response instanceof Error
      ? Promise.reject(response)
      : Promise.resolve(response),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const fillPasswords = async (
  user: ReturnType<typeof userEvent.setup>,
  password: string,
  confirm: string,
) => {
  await user.type(screen.getByLabelText('New Password*'), password);
  await user.type(screen.getByLabelText('Confirm Password*'), confirm);
};

const resetButton = () =>
  screen.getByRole('button', { name: 'Reset password' });

describe('ResetPasswordPage with a valid link', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  afterEach(() => {
    router?.dispose();
    router = null;
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it('shows the new password form', () => {
    renderAt(`/reset-password${LINK_HASH}`);

    expect(
      screen.getByRole('heading', { name: 'Reset Password' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('New Password*')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm Password*')).toBeInTheDocument();
    expect(screen.queryByLabelText('Email*')).toBeNull();
    expect(screen.getByTestId('reset-password-form')).toBeInTheDocument();
  });

  it('removes the tokens from the address bar and keeps them out of the DOM', async () => {
    renderAt(`/reset-password${LINK_HASH}`);

    await waitFor(() => {
      expect(window.location.hash).toBe('');
    });
    expect(window.location.pathname).toBe('/reset-password');
    expect(document.body.innerHTML).not.toContain('access-abc');
    expect(document.body.innerHTML).not.toContain('refresh-xyz');
  });

  it('keeps the button disabled until the passwords are valid and equal', async () => {
    const user = userEvent.setup();
    renderAt(`/reset-password${LINK_HASH}`);

    expect(resetButton()).toHaveAttribute('aria-disabled', 'true');
    await fillPasswords(user, 'weak', 'weak');
    expect(resetButton()).toHaveAttribute('aria-disabled', 'true');

    await user.clear(screen.getByLabelText('New Password*'));
    await user.type(screen.getByLabelText('New Password*'), VALID_PASSWORD);
    await user.clear(screen.getByLabelText('Confirm Password*'));
    await user.type(
      screen.getByLabelText('Confirm Password*'),
      `${VALID_PASSWORD}x`,
    );
    expect(resetButton()).toHaveAttribute('aria-disabled', 'true');

    await user.clear(screen.getByLabelText('Confirm Password*'));
    await user.type(screen.getByLabelText('Confirm Password*'), VALID_PASSWORD);
    expect(resetButton()).toBeEnabled();
  });

  it('sends the tokens and the new password, then goes to login with a success notice', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(Response.json({ message: 'Password updated' }));
    const current = renderAt(`/reset-password${LINK_HASH}`);

    await fillPasswords(user, VALID_PASSWORD, VALID_PASSWORD);
    await user.click(resetButton());

    await waitFor(() => {
      expect(current.state.location.pathname).toBe('/login');
    });
    expect(current.state.location.state).toEqual(PASSWORD_RESET_STATE);
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accessToken: 'access-abc',
        refreshToken: 'refresh-xyz',
        password: VALID_PASSWORD,
      }),
    });
  });

  it('shows the same-password message and keeps the form', async () => {
    const user = userEvent.setup();
    mockFetch(
      Response.json({ message: SAME_PASSWORD_MESSAGE }, { status: 400 }),
    );
    renderAt(`/reset-password${LINK_HASH}`);

    await fillPasswords(user, VALID_PASSWORD, VALID_PASSWORD);
    await user.click(resetButton());

    expect(await screen.findByText(SAME_PASSWORD_MESSAGE)).toBeInTheDocument();
    expect(screen.getByLabelText('New Password*')).toBeInTheDocument();
  });

  it('shows the policy message when the API rejects the password', async () => {
    const user = userEvent.setup();
    mockFetch(
      Response.json({ message: PASSWORD_POLICY_MESSAGE }, { status: 400 }),
    );
    renderAt(`/reset-password${LINK_HASH}`);

    await fillPasswords(user, VALID_PASSWORD, VALID_PASSWORD);
    await user.click(resetButton());

    expect(
      await screen.findByText(PASSWORD_POLICY_MESSAGE),
    ).toBeInTheDocument();
  });

  it('replaces the form with a new-link message when the link is rejected', async () => {
    const user = userEvent.setup();
    mockFetch(
      Response.json({ message: 'Invalid or expired link' }, { status: 400 }),
    );
    renderAt(`/reset-password${LINK_HASH}`);

    await fillPasswords(user, VALID_PASSWORD, VALID_PASSWORD);
    await user.click(resetButton());

    expect(
      await screen.findByText('This link is no longer valid'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('New Password*')).toBeNull();
    const newLink = screen.getByRole('link', { name: 'Request a new link' });
    expect(newLink).toHaveAttribute('href', '/forgot-password');
    expect(newLink).toHaveFocus();
  });

  it('shows the retry message when the network is down', async () => {
    const user = userEvent.setup();
    mockFetch(new TypeError('Failed to fetch'));
    renderAt(`/reset-password${LINK_HASH}`);

    await fillPasswords(user, VALID_PASSWORD, VALID_PASSWORD);
    await user.click(resetButton());

    expect(
      await screen.findByText(
        'We couldn’t complete your request. Please try again.',
      ),
    ).toBeInTheDocument();
  });

  it('ignores Cancel and a second submit while sending', async () => {
    const user = userEvent.setup();
    // Never answers: the page stays in the sending state.
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal('fetch', fetchMock);
    const current = renderAt(`/reset-password${LINK_HASH}`);

    await fillPasswords(user, VALID_PASSWORD, VALID_PASSWORD);
    await user.click(resetButton());
    const sending = await screen.findByRole('button', { name: 'Resetting…' });
    expect(sending).toHaveFocus();
    await user.click(sending);
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    await user.click(cancel);

    expect(cancel).toHaveAttribute('aria-disabled', 'true');
    expect(current.state.location.pathname).toBe('/reset-password');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('takes over a new link opened in the same tab', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      Response.json({ message: 'Invalid or expired link' }, { status: 400 }),
    );
    const current = renderAt(`/reset-password${LINK_HASH}`);
    await fillPasswords(user, VALID_PASSWORD, VALID_PASSWORD);
    await user.click(resetButton());
    await screen.findByText('This link is no longer valid');

    await act(() =>
      current.navigate(
        '/reset-password#access_token=access-new&refresh_token=refresh-new',
      ),
    );

    await waitFor(() => {
      expect(window.location.hash).toBe('');
    });
    expect(screen.getByLabelText('New Password*')).toHaveValue('');
    await fillPasswords(user, VALID_PASSWORD, VALID_PASSWORD);
    await user.click(resetButton());
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/auth/reset',
      expect.objectContaining({
        body: JSON.stringify({
          accessToken: 'access-new',
          refreshToken: 'refresh-new',
          password: VALID_PASSWORD,
        }),
      }),
    );
  });

  it('cancels back to login without changing the password', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(Response.json({ message: 'ok' }));
    const current = renderAt(`/reset-password${LINK_HASH}`);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(current.state.location.pathname).toBe('/login');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ResetPasswordPage without a usable link', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  afterEach(() => {
    router?.dispose();
    router = null;
    window.history.replaceState(null, '', '/');
  });

  it('shows the new-link message when the fragment has no tokens', () => {
    renderAt('/reset-password#error=access_denied&error_code=otp_expired');

    expect(
      screen.getByText('This link is no longer valid'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('New Password*')).toBeNull();
  });

  it('shows the new-link message when there is no fragment', () => {
    renderAt('/reset-password');

    const newLink = screen.getByRole('link', { name: 'Request a new link' });
    // On page load the focus is not moved.
    expect(newLink).not.toHaveFocus();
  });
});

describe('ResetPasswordPage for a signed-in user', () => {
  afterEach(() => {
    router?.dispose();
    router = null;
    window.history.replaceState(null, '', '/');
  });

  it('sends the user back to the app', async () => {
    useAuthStore
      .getState()
      .setSession(
        { id: 'u1', email: 'a@b.c', firstName: 'A', lastName: 'B' },
        'user',
        null,
      );
    const current = renderAt(`/reset-password${LINK_HASH}`);

    await waitFor(() => {
      expect(current.state.location.pathname).toBe('/');
    });
    expect(screen.queryByLabelText('New Password*')).toBeNull();
  });
});
