import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useAuthStore from '../../stores/authStore';
import ForgotPasswordPage from './ForgotPasswordPage';
import { stubTurnstile } from '@/lib/captcha/testTurnstile';
import { CAPTCHA_PENDING_HINT } from '@/lib/feedbackMessages';
import useServiceStatusStore from '@/stores/serviceStatusStore';
import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
} from '@shared/captcha';

function CurrentPath() {
  const { pathname } = useLocation();
  return <p>{`at ${pathname}`}</p>;
}

const renderPage = (initialEntry = '/forgot-password') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="*" element={<CurrentPath />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const sendButton = () =>
  screen.getByRole('button', { name: 'Send reset link' });

const mockFetch = (response: Response | Error) => {
  const fetchMock = vi.fn(() =>
    response instanceof Error
      ? Promise.reject(response)
      : Promise.resolve(response),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks only for the email', () => {
    renderPage();

    expect(
      screen.getByRole('heading', { name: 'Forgot password' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email*')).toBeInTheDocument();
    expect(screen.queryByLabelText(/password\*/i)).toBeNull();
    expect(screen.getByTestId('forgot-password-form')).toBeInTheDocument();
  });

  it('keeps the button disabled until the email is valid', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    await user.type(screen.getByLabelText('Email*'), 'jane@example');
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    await user.type(screen.getByLabelText('Email*'), '.com');
    expect(sendButton()).toBeEnabled();
  });

  it('posts the email to the recovery endpoint', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(Response.json({ message: 'ok' }));
    renderPage();

    await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
    await user.click(sendButton());

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'jane@example.com',
        captchaToken: 'captcha-token',
      }),
    });
  });

  it('shows the same confirmation whatever the answer is, and focuses it', async () => {
    const user = userEvent.setup();
    mockFetch(Response.json({ message: 'ok' }));
    renderPage();

    await user.type(screen.getByLabelText('Email*'), 'nobody@example.com');
    await user.click(sendButton());

    const heading = await screen.findByRole('heading', {
      name: 'Check your email',
    });
    expect(heading).toHaveFocus();
    expect(
      screen.getByText(
        'If the email is registered, you will receive a link to reset your password.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps the focus on the button and sends once while sending', async () => {
    const user = userEvent.setup();
    // Never answers: the page stays in the sending state.
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
    await user.click(sendButton());
    const sending = await screen.findByRole('button', { name: 'Sending…' });
    await user.click(sending);

    expect(sending).toHaveAttribute('aria-disabled', 'true');
    expect(sending).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows the rate limit message on 429 and keeps the form', async () => {
    const user = userEvent.setup();
    mockFetch(new Response(null, { status: 429 }));
    renderPage();

    await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
    await user.click(sendButton());

    expect(
      await screen.findByText(
        'Too many attempts. Please wait a moment and try again.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email*')).toBeInTheDocument();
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
      await user.type(screen.getByLabelText('Email*'), 'jane@example.com');

      expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
      expect(sendButton()).toHaveAccessibleDescription(CAPTCHA_PENDING_HINT);
    });

    it('does not call a refused submit a validation error when only the token is missing', async () => {
      turnstile.restore();
      turnstile = stubTurnstile({ givesToken: false });
      const user = userEvent.setup();
      renderPage();
      await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
      await user.click(sendButton());

      expect(screen.queryByText('Validation Error')).not.toBeInTheDocument();
    });

    it('asks the widget for a new token after the submit', async () => {
      mockFetch(
        Response.json({ message: CAPTCHA_FAILED_MESSAGE }, { status: 400 }),
      );
      const user = userEvent.setup();
      renderPage();
      await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
      await user.click(sendButton());

      await waitFor(() => expect(turnstile.reset).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(sendButton()).toBeEnabled());
    });

    it('says the security check did not pass', async () => {
      mockFetch(
        Response.json({ message: CAPTCHA_FAILED_MESSAGE }, { status: 400 }),
      );
      const user = userEvent.setup();
      renderPage();
      await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
      await user.click(sendButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The security check did not pass',
      );
    });

    it('says the security check is unavailable, without the outage page', async () => {
      mockFetch(
        Response.json(
          { message: CAPTCHA_UNAVAILABLE_MESSAGE },
          { status: 503 },
        ),
      );
      const user = userEvent.setup();
      renderPage();
      await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
      await user.click(sendButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'We couldn’t run the security check',
      );
      expect(useServiceStatusStore.getState().isUnavailable).toBe(false);
    });
  });

  it('shows the retry message when the network is down', async () => {
    const user = userEvent.setup();
    mockFetch(new TypeError('Failed to fetch'));
    renderPage();

    await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
    await user.click(sendButton());

    expect(
      await screen.findByText(
        'We couldn’t complete your request. Please try again.',
      ),
    ).toBeInTheDocument();
  });

  it('links back to the login page', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('link', { name: 'Back to log in' }));

    expect(screen.getByText('at /login')).toBeInTheDocument();
  });

  it('sends a signed-in user back to the app', async () => {
    useAuthStore
      .getState()
      .setSession(
        { id: 'u1', email: 'a@b.c', firstName: 'A', lastName: 'B' },
        'user',
        null,
      );
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('at /')).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('heading', { name: 'Forgot password' }),
    ).toBeNull();
  });
});
