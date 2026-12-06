import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DeleteAccountModal from './DeleteAccountModal';

const renderModal = (onCancel = vi.fn()) => {
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <DeleteAccountModal open onCancel={onCancel} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, onCancel };
};

const button = (name: string) => screen.getByRole('button', { name });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('DeleteAccountModal', () => {
  it('warns that the deletion cannot be undone', () => {
    renderModal();

    expect(
      screen.getByRole('alertdialog', { name: 'Delete account' }),
    ).toHaveAccessibleDescription(/cannot be undone/);
  });

  it('cancels without sending anything', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { onCancel } = renderModal();

    await userEvent.click(button('Cancel'));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // The region is there before the click and only its text changes, or screen
  // readers would not announce it.
  it('says to screen readers that the account is being deleted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    );
    renderModal();
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    await userEvent.click(button('Delete my account'));

    await waitFor(() =>
      expect(status).toHaveTextContent('Deleting your account…'),
    );
  });

  it('shows the progress and cannot be cancelled while deleting', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    );
    renderModal();

    await userEvent.click(button('Delete my account'));

    expect(
      await screen.findByRole('button', { name: 'Deleting…' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(button('Cancel')).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    [
      'a server error',
      () => Promise.resolve(new Response(null, { status: 500 })),
      'We couldn’t delete your account. Please try again.',
    ],
    [
      'a network error',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'We couldn’t delete your account. Please try again.',
    ],
    [
      'too many attempts',
      () => Promise.resolve(new Response(null, { status: 429 })),
      'Too many attemptsPlease wait a moment and try again.',
    ],
  ])('stays open and offers a retry after %s', async (_l, answer, message) => {
    const fetchMock = vi.fn(answer);
    vi.stubGlobal('fetch', fetchMock);
    renderModal();

    await userEvent.click(button('Delete my account'));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    await userEvent.click(button('Try again'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('forgets the failure once cancelled', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );
    renderModal();
    await userEvent.click(button('Delete my account'));
    await screen.findByRole('alert');

    await userEvent.click(button('Cancel'));

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(button('Delete my account')).toBeInTheDocument();
  });
});
