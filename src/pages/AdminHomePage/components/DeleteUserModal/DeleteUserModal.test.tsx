import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserListItem } from '@/lib/users/usersApi';
import DeleteUserModal from './DeleteUserModal';

const user: UserListItem = {
  id: 'u1',
  first_name: 'Chiara',
  last_name: 'Rossi',
  email: 'chiara.rossi@email.com',
  role: 'user',
  status: 'active',
};

const mockFetch = (...responses: Array<Response | Promise<Response>>) => {
  const fetchMock = vi.fn();
  for (const response of responses) {
    fetchMock.mockImplementationOnce(() => Promise.resolve(response));
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderModal = (props: { user?: UserListItem | null } = { user }) => {
  const onCancel = vi.fn();
  const onDeleted = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DeleteUserModal
        user={props.user ?? null}
        onCancel={onCancel}
        onDeleted={onDeleted}
      />
    </QueryClientProvider>,
  );
  return { onCancel, onDeleted };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('DeleteUserModal', () => {
  it('asks for confirmation with the text of the design', () => {
    renderModal();

    expect(
      screen.getByRole('alertdialog', { name: 'Delete user' }),
    ).toHaveAccessibleDescription(
      'Chiara Rossi will be deleted permanently, with all their data. This cannot be undone.',
    );
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('is closed without a user', () => {
    renderModal({ user: null });
    expect(
      screen.getByRole('alertdialog', { hidden: true }),
    ).not.toHaveAttribute('open');
  });

  it('deletes the user and reports it', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 204 }));
    const { onDeleted } = renderModal();

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith('/api/users/u1', {
      method: 'DELETE',
    });
  });

  it('calls onCancel from Cancel without deleting', async () => {
    const fetchMock = mockFetch();
    const { onCancel } = renderModal();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows "Deleting…" and ignores clicks while it runs', async () => {
    let finish: (response: Response) => void = () => {};
    const fetchMock = mockFetch(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    const { onDeleted } = renderModal();

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const busy = await screen.findByRole('button', { name: 'Deleting…' });
    // The new label of the button is not reliably announced.
    expect(screen.getByRole('status')).toHaveTextContent('Deleting user…');
    await userEvent.click(busy);
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    finish(new Response(null, { status: 204 }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  });

  it.each([
    [429, 'Too many attempts. Please wait a moment and try again.'],
    [500, 'We couldn’t delete the user. Please try again.'],
  ])('shows the error of a %i and offers "Try again"', async (status, text) => {
    mockFetch(new Response(null, { status }));
    const { onDeleted } = renderModal();

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
