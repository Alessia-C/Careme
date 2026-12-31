import { render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import usePrivacyStore from '@/stores/privacyStore';
import { stubTurnstile } from '@/lib/captcha/testTurnstile';
import { CAPTCHA_PENDING_HINT } from '@/lib/feedbackMessages';
import useServiceStatusStore from '@/stores/serviceStatusStore';
import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
} from '@shared/captcha';
import SignupPage from './SignupPage';

const VALID_PASSWORD = 'Str0ng!pass';

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SignupPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const submitButton = () =>
  screen.getByRole('button', { name: /create account/i });

const privacyCheckbox = () =>
  screen.getByRole('checkbox', { name: /read the privacy policy/i });

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('First Name*'), 'Jane');
  await user.type(screen.getByLabelText('Last Name*'), 'Doe');
  await user.type(screen.getByLabelText('Email*'), 'jane@example.com');
  await user.type(screen.getByLabelText('Password*'), VALID_PASSWORD);
  await user.type(screen.getByLabelText('Confirm Password*'), VALID_PASSWORD);
  await user.click(privacyCheckbox());
}

describe('SignupPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(() =>
      Promise.resolve(new Response(null, { status: 201 })),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks to confirm the privacy policy and opens it in the modal', async () => {
    renderPage();

    const form = screen.getByTestId('signup-form');
    expect(form).toHaveTextContent(
      'I confirm that I have read the Privacy Policy.',
    );

    // The sentence is the only entry: no footer on the signup page.
    expect(
      screen.getAllByRole('button', { name: 'Privacy Policy' }),
    ).toHaveLength(1);

    await userEvent.click(
      within(form).getByRole('button', { name: 'Privacy Policy' }),
    );

    expect(usePrivacyStore.getState().isOpen).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    usePrivacyStore.getState().close();
  });

  it('renders the form with a link to the login page', () => {
    renderPage();
    expect(
      screen.getByRole('heading', { name: 'Create your account' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('signup-form')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('keeps the submit button disabled while the form is empty', () => {
    renderPage();
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('enables the submit button when every field is valid', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
    expect(submitButton()).toBeEnabled();
  });

  it('keeps the button disabled until the privacy policy is accepted', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
    await user.click(privacyCheckbox());
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true');

    await user.click(privacyCheckbox());
    expect(submitButton()).toBeEnabled();
  });

  it('explains that the privacy policy is required after leaving the checkbox unchecked', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(privacyCheckbox());
    await user.tab();
    await user.click(privacyCheckbox());
    await user.tab();
    expect(privacyCheckbox()).toHaveAccessibleDescription(
      'You need to accept the Privacy Policy to create an account.',
    );

    await user.click(privacyCheckbox());
    expect(privacyCheckbox()).not.toHaveAttribute('aria-invalid');
  });

  it('marks the checkbox as required with an asterisk, like the other fields', () => {
    renderPage();

    expect(screen.getByTestId('signup-form')).toHaveTextContent(
      'I confirm that I have read the Privacy Policy.*',
    );
  });

  it('explains the missing consent when the form is sent without touching the checkbox', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('First Name*'), 'Jane');
    expect(privacyCheckbox()).not.toHaveAttribute('aria-invalid');

    await user.click(submitButton());

    expect(privacyCheckbox()).toHaveAttribute('aria-invalid', 'true');
    expect(privacyCheckbox()).toHaveAccessibleDescription(
      'You need to accept the Privacy Policy to create an account.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows an inline error for an empty first name after blur', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByLabelText('First Name*'));
    await user.tab();
    expect(screen.getByText('First name is required')).toBeInTheDocument();
    expect(screen.getByLabelText('First Name*')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('shows an inline error for a malformed email after blur', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('Email*'), 'not-an-email');
    await user.tab();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
  });

  it('shows the password requirements only after the field is focused', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.queryByText('1 uppercase letter')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Password*'));
    expect(screen.getByText('1 uppercase letter')).toBeInTheDocument();
  });

  it('replaces the checklist with an error message after blur on an invalid password', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('Password*'), 'weakpass');
    await user.tab();
    expect(screen.getByLabelText('Password*')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.queryByText('1 uppercase letter')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Password*')).toHaveAccessibleDescription(
      /^Invalid password/,
    );
  });

  it('replaces the match check with an error message after blur on a mismatched confirmation', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('Password*'), VALID_PASSWORD);
    await user.type(screen.getByLabelText('Confirm Password*'), 'different');
    await user.tab();
    expect(screen.getByLabelText('Confirm Password*')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.queryByText('Passwords match')).not.toBeInTheDocument();
    expect(
      screen.getByLabelText('Confirm Password*'),
    ).toHaveAccessibleDescription('Passwords do not match');
  });

  it('blocks the button when the password misses a requirement', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
    await user.clear(screen.getByLabelText('Password*'));
    await user.type(screen.getByLabelText('Password*'), 'weakpass');
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('blocks the button when the confirmation differs', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
    await user.type(screen.getByLabelText('Confirm Password*'), 'x');
    await user.tab();
    expect(screen.getByLabelText('Confirm Password*')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('sends the form values to the API and shows the check-email message', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
    await user.click(submitButton());

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Account created successfully!' }),
      ).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/auth/signup');
    expect(JSON.parse(init.body)).toEqual({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
      password: VALID_PASSWORD,
      captchaToken: 'captcha-token',
    });
    expect(screen.getByRole('heading')).toHaveFocus();
    await waitFor(() =>
      expect(document.title).toBe('Account created – Careme'),
    );
  });

  it('disables the button and shows progress while submitting', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
    await user.click(submitButton());

    expect(
      await screen.findByRole('button', { name: 'Creating account…' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows a generic error alert when the API fails', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 400 }));
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
    await user.click(submitButton());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong');
    expect(alert).toHaveTextContent('Please try again');
    expect(submitButton()).toBeEnabled();
  });

  it('shows the same generic error when the account limit is reached', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ message: 'Unable to complete signup' }, { status: 400 }),
    );
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong',
    );
    expect(screen.queryByText(/closed/i)).not.toBeInTheDocument();
    expect(submitButton()).toBeEnabled();
  });

  it('shows a specific message on rate limit', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 429 }));
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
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
      await fillValidForm(user);

      expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
      expect(submitButton()).toHaveAccessibleDescription(CAPTCHA_PENDING_HINT);
    });

    it('does not call a refused submit a validation error when only the token is missing', async () => {
      turnstile.restore();
      turnstile = stubTurnstile({ givesToken: false });
      const user = userEvent.setup();
      renderPage();
      await fillValidForm(user);
      await user.click(submitButton());

      expect(screen.queryByText('Validation Error')).not.toBeInTheDocument();
    });

    it('asks the widget for a new token after the submit', async () => {
      fetchMock.mockResolvedValue(
        Response.json({ message: CAPTCHA_FAILED_MESSAGE }, { status: 400 }),
      );
      const user = userEvent.setup();
      renderPage();
      await fillValidForm(user);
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
      await fillValidForm(user);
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
      await fillValidForm(user);
      await user.click(submitButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'We couldn’t run the security check',
      );
      expect(useServiceStatusStore.getState().isUnavailable).toBe(false);
    });
  });

  it('shows the generic error on a network failure and allows a retry', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const user = userEvent.setup();
    renderPage();
    await fillValidForm(user);
    await user.click(submitButton());
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.click(submitButton());
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Account created successfully!' }),
      ).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
