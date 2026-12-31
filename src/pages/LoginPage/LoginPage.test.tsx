import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useAuthStore from '@/stores/authStore';
import LoginPage from './LoginPage';
import { FEEDBACK_AUTO_CLOSE_MS } from '@/lib/feedbackMessages';
import { stubTurnstile } from '@/lib/captcha/testTurnstile';
import { CAPTCHA_PENDING_HINT } from '@/lib/feedbackMessages';
import useServiceStatusStore from '@/stores/serviceStatusStore';
import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
} from '@shared/captcha';
import { PASSWORD_RESET_STATE } from '@/lib/auth/passwordResetState';

const loginResponse = () =>
  Response.json({
    message: 'Login successful',
    user: {
      id: 'user-1',
      email: 'jane@example.com',
      role: 'admin',
      first_name: 'Ada',
      last_name: 'Lovelace',
    },
    expires_at: 1790000000,
  });

function StateProbe() {
  const { state } = useLocation();
  return <p>{`router state: ${JSON.stringify(state)}`}</p>;
}

function CurrentPath() {
  const { pathname, search } = useLocation();
  return <p>{`at ${pathname}${search}`}</p>;
}

const renderPage = (initialEntry: string | object = '/login') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/login"
            element={
              <>
                <StateProbe />
                <LoginPage />
              </>
            }
          />
          <Route path="*" element={<CurrentPath />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const submitButton = () => screen.getByRole('button', { name: /sign in/i });

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
  await user.type(screen.getByLabelText('Password*'), 'any-password');
}

describe('LoginPage - after the session expired', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  const expiredState = { signedOut: true, expired: true };

  it('says the session expired and focuses the heading', () => {
    renderPage({ pathname: '/login', state: expiredState });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Your session expired due to inactivity',
    );
    expect(screen.queryByText('You have been signed out')).toBeNull();
    expect(screen.getByTestId('login-form')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toHaveFocus();
  });

  it('clears the navigation state but keeps the message visible', async () => {
    renderPage({ pathname: '/login', state: expiredState });

    expect(await screen.findByText('router state: null')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('removes the message after 8 seconds, like the signed out one', () => {
    vi.useFakeTimers();
    try {
      renderPage({ pathname: '/login', state: expiredState });

      act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS - 1));
      expect(screen.getByRole('status')).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(1));
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads the message together with the heading it focuses', () => {
    renderPage({ pathname: '/login', state: expiredState });

    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toHaveAccessibleDescription('Your session expired due to inactivity');
  });
});

describe('LoginPage - after the account was deleted', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  const deletedState = { signedOut: true, deleted: true };

  it('confirms the deletion and focuses the heading', () => {
    renderPage({ pathname: '/login', state: deletedState });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Your account has been deleted',
    );
    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toHaveFocus();
  });

  it('removes the message after 8 seconds, not before', () => {
    vi.useFakeTimers();
    try {
      renderPage({ pathname: '/login', state: deletedState });

      act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS - 1));
      expect(screen.getByRole('status')).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(1));
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('can be closed before it disappears', async () => {
    renderPage({ pathname: '/login', state: deletedState });

    await userEvent.click(
      screen.getByRole('button', { name: 'Close message' }),
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('LoginPage - after a logout', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  it('tells the user they were signed out and focuses the heading', () => {
    renderPage({ pathname: '/login', state: { signedOut: true } });

    expect(screen.getByRole('status')).toHaveTextContent(
      'You have been signed out',
    );
    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toHaveFocus();
  });

  it('clears the navigation state but keeps the message visible', async () => {
    renderPage({ pathname: '/login', state: { signedOut: true } });

    expect(await screen.findByText('router state: null')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'You have been signed out',
    );
  });

  it('removes the message after 8 seconds', () => {
    vi.useFakeTimers();
    try {
      renderPage({ pathname: '/login', state: { signedOut: true } });

      act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS - 1));
      expect(screen.getByRole('status')).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(1));
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('closes the message with its close button', async () => {
    renderPage({ pathname: '/login', state: { signedOut: true } });

    await userEvent.click(
      screen.getByRole('button', { name: 'Close message' }),
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('moves the focus to the heading when the message is closed', async () => {
    renderPage({ pathname: '/login', state: { signedOut: true } });

    screen.getByRole('button', { name: 'Close message' }).focus();
    await userEvent.keyboard('{Enter}');

    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toHaveFocus();
  });

  it('moves the focus to the heading when the timer closes a focused message', () => {
    vi.useFakeTimers();
    try {
      renderPage({ pathname: '/login', state: { signedOut: true } });
      screen.getByRole('button', { name: 'Close message' }).focus();

      act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS));

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Sign in to your account' }),
      ).toHaveFocus();
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves the focus alone when the timer closes a message that is not focused', () => {
    vi.useFakeTimers();
    try {
      renderPage({ pathname: '/login', state: { signedOut: true } });
      screen.getByLabelText('Email*').focus();

      act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS));

      expect(screen.getByLabelText('Email*')).toHaveFocus();
    } finally {
      vi.useRealTimers();
    }
  });

  it('puts the message after the form, in the order it is shown', () => {
    renderPage({ pathname: '/login', state: { signedOut: true } });

    const form = screen.getByLabelText('Email*');
    const message = screen.getByRole('status');
    expect(
      form.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('reads the message together with the heading it focuses', () => {
    renderPage({ pathname: '/login', state: { signedOut: true } });

    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toHaveAccessibleDescription('You have been signed out');
  });

  it('does not describe the heading when there is no message', () => {
    renderPage();

    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).not.toHaveAttribute('aria-describedby');
  });

  it('warns with an alert when the logout was not confirmed', () => {
    renderPage({
      pathname: '/login',
      state: { signedOut: true, confirmed: false },
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      "We couldn't confirm the sign out",
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'may still be active on this device',
    );
    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toHaveFocus();
  });

  it('keeps the unconfirmed warning until it is closed, with no timer', async () => {
    vi.useFakeTimers();
    try {
      renderPage({
        pathname: '/login',
        state: { signedOut: true, confirmed: false },
      });

      act(() => vi.advanceTimersByTime(60_000));
      expect(screen.getByRole('alert')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    await userEvent.click(
      screen.getByRole('button', { name: 'Close message' }),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('clears the navigation state also for the unconfirmed warning', async () => {
    renderPage({
      pathname: '/login',
      state: { signedOut: true, confirmed: false },
    });

    expect(await screen.findByText('router state: null')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('shows no message and keeps the focus where it is on a normal visit', () => {
    renderPage();

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).not.toHaveFocus();
  });
});

describe('LoginPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    useAuthStore.getState().clearSession();
    fetchMock = vi.fn(() => Promise.resolve(loginResponse()));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the form with a link to the signup page', () => {
    renderPage();

    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Go to the registration' }),
    ).toHaveAttribute('href', '/signup');
  });

  it('links to the forgot password page', () => {
    renderPage();

    expect(
      screen.getByRole('link', { name: 'Forgot password?' }),
    ).toHaveAttribute('href', '/forgot-password');
  });

  it('keeps the submit button disabled while the form is empty', () => {
    renderPage();
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('says why nothing was sent when the empty form is submitted', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(submitButton());

    expect(screen.getByText('Validation Error')).toBeInTheDocument();
    expect(screen.getByText('Please fix the errors')).toBeInTheDocument();
  });

  it('enables the button with a valid email and any non-empty password', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillForm(user);
    expect(submitButton()).toBeEnabled();
  });

  it('does not apply the signup password policy', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
    await user.type(screen.getByLabelText('Password*'), 'a');
    expect(submitButton()).toBeEnabled();
    expect(screen.queryByText('1 uppercase letter')).not.toBeInTheDocument();
  });

  it('shows an inline error for a malformed email after blur', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('Email*'), 'not-an-email');
    await user.tab();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
  });

  it('marks an empty password as invalid after blur', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByLabelText('Password*'));
    await user.tab();
    expect(screen.getByLabelText('Password*')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('sends the credentials, stores the session and goes to the homepage', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillForm(user);
    await user.click(submitButton());

    expect(await screen.findByText('at /')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/auth/login');
    expect(JSON.parse(init.body)).toEqual({
      email: 'jane@example.com',
      password: 'any-password',
      captchaToken: 'captcha-token',
    });
    const { user: sessionUser, role } = useAuthStore.getState();
    expect(sessionUser).toEqual({
      id: 'user-1',
      email: 'jane@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
    });
    expect(role).toBe('admin');
  });

  it('goes back to the page requested before the login', async () => {
    const user = userEvent.setup();
    renderPage('/login?next=%2Fproducts%3Fpage%3D2');
    await fillForm(user);
    await user.click(submitButton());

    expect(await screen.findByText('at /products?page=2')).toBeInTheDocument();
  });

  it('ignores an external next and goes to the homepage', async () => {
    const user = userEvent.setup();
    renderPage('/login?next=https%3A%2F%2Fevil.example');
    await fillForm(user);
    await user.click(submitButton());

    expect(await screen.findByText('at /')).toBeInTheDocument();
  });

  it('redirects an already authenticated user to the homepage', () => {
    useAuthStore.getState().setSession(
      {
        id: 'user-1',
        email: 'jane@example.com',
        firstName: 'Jane',
        lastName: 'Doe',
      },
      'user',
    );
    renderPage();

    expect(screen.getByText('at /')).toBeInTheDocument();
  });

  it('disables the button and shows progress while submitting', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    renderPage();
    await fillForm(user);
    await user.click(submitButton());

    expect(
      await screen.findByRole('button', { name: 'Signing in…' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([400, 403])(
    'shows the same generic credentials error on %i',
    async (status) => {
      fetchMock.mockResolvedValue(new Response(null, { status }));
      const user = userEvent.setup();
      renderPage();
      await fillForm(user);
      await user.click(submitButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Invalid email or password',
      );
      expect(useAuthStore.getState().user).toBeNull();
      expect(submitButton()).toBeEnabled();
    },
  );

  it('shows a specific message on rate limit', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 429 }));
    const user = userEvent.setup();
    renderPage();
    await fillForm(user);
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts',
    );
  });

  describe('captcha', () => {
    let turnstile: ReturnType<typeof stubTurnstile>;

    beforeEach(() => {
      useServiceStatusStore.setState({ isUnavailable: false });
      turnstile = stubTurnstile({ givesToken: true });
    });

    afterEach(() => turnstile.restore());

    it('keeps the button disabled until the security check gives a token', async () => {
      turnstile.restore();
      turnstile = stubTurnstile({ givesToken: false });
      const user = userEvent.setup();
      renderPage();
      await fillForm(user);

      expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
      expect(submitButton()).toHaveAccessibleDescription(CAPTCHA_PENDING_HINT);
    });

    it('does not call a refused submit a validation error when only the token is missing', async () => {
      turnstile.restore();
      turnstile = stubTurnstile({ givesToken: false });
      const user = userEvent.setup();
      renderPage();
      await fillForm(user);
      await user.click(submitButton());

      expect(screen.queryByText('Validation Error')).not.toBeInTheDocument();
    });

    it('asks the widget for a new token after the submit', async () => {
      fetchMock.mockResolvedValue(
        Response.json({ message: CAPTCHA_FAILED_MESSAGE }, { status: 400 }),
      );
      const user = userEvent.setup();
      renderPage();
      await fillForm(user);
      await user.click(submitButton());

      await waitFor(() => expect(turnstile.reset).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(submitButton()).toBeEnabled());
    });

    it('says the security check did not pass', async () => {
      fetchMock.mockResolvedValue(
        Response.json({ message: CAPTCHA_FAILED_MESSAGE }, { status: 400 }),
      );
      const user = userEvent.setup();
      renderPage();
      await fillForm(user);
      await user.click(submitButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The security check did not pass',
      );
    });

    it('says the security check is unavailable, without the outage page', async () => {
      fetchMock.mockResolvedValue(
        Response.json(
          { message: CAPTCHA_UNAVAILABLE_MESSAGE },
          { status: 503 },
        ),
      );
      const user = userEvent.setup();
      renderPage();
      await fillForm(user);
      await user.click(submitButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'We couldn’t run the security check',
      );
      expect(useServiceStatusStore.getState().isUnavailable).toBe(false);
    });
  });

  it('shows a retry message on a network failure and allows a retry', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const user = userEvent.setup();
    renderPage();
    await fillForm(user);
    await user.click(submitButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('try again');

    await user.click(submitButton());
    await waitFor(() => expect(screen.getByText('at /')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('LoginPage - after a failed session restore', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      role: null,
      restoreStatus: 'failed',
    });
  });

  it('shows an error alert and focuses the heading', () => {
    renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent(
      "We couldn't restore your session",
    );
    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toHaveFocus();
  });

  it('describes the heading with the message', () => {
    renderPage();

    expect(
      screen.getByRole('heading', { name: 'Sign in to your account' }),
    ).toHaveAccessibleDescription(/couldn't restore your session/);
  });

  it('shows the message only once', () => {
    renderPage();

    expect(useAuthStore.getState().restoreStatus).toBe('restored');
  });

  it('keeps the message until it is closed', async () => {
    vi.useFakeTimers();
    try {
      renderPage();
      act(() => vi.advanceTimersByTime(60_000));
      expect(screen.getByRole('alert')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    await userEvent.click(
      screen.getByRole('button', { name: 'Close message' }),
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows nothing when the restore went fine', () => {
    useAuthStore.setState({ restoreStatus: 'restored' });
    renderPage();

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('LoginPage - after a password reset', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  it('confirms the new password with a success message', () => {
    renderPage({ pathname: '/login', state: PASSWORD_RESET_STATE });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Your password has been reset',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Log in with your new password.',
    );
  });

  it('keeps the message until the user closes it', async () => {
    const user = userEvent.setup();
    renderPage({ pathname: '/login', state: PASSWORD_RESET_STATE });

    await user.click(screen.getByRole('button', { name: 'Close message' }));

    expect(screen.queryByText('Your password has been reset')).toBeNull();
  });
});
