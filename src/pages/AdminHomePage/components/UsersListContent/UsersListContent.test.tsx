import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { UserListItem } from '@/lib/users/usersApi';
import UsersListContent from './UsersListContent';

const user: UserListItem = {
  id: 'u1',
  first_name: 'Chiara',
  last_name: 'Rossi',
  email: 'chiara.rossi@email.com',
  role: 'user',
  status: 'active',
};

const renderContent = (
  overrides: Partial<Parameters<typeof UsersListContent>[0]> = {},
) => {
  const handlers = {
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onPageSizeChange: vi.fn(),
    onRetry: vi.fn(),
    onSelect: vi.fn(),
  };
  render(
    <UsersListContent
      users={[user]}
      total={1}
      page={0}
      pageSize={10}
      pageSizeOptions={[5, 10, 20]}
      search=""
      isPending={false}
      isError={false}
      isPlaceholderData={false}
      {...handlers}
      {...overrides}
    />,
  );
  return handlers;
};

describe('UsersListContent', () => {
  it('shows the loading state while the first page loads', () => {
    renderContent({ isPending: true, users: [], total: 0 });

    expect(screen.getByText('Loading users…')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the empty state when there are no users', () => {
    renderContent({ users: [], total: 0 });

    expect(
      screen.getByRole('heading', { name: 'No users yet' }),
    ).toBeInTheDocument();
  });

  it('shows a "no users found" state when a search has no match', () => {
    renderContent({ users: [], total: 0, search: 'zzz' });

    expect(
      screen.getByRole('heading', { name: 'No users found' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Try another name or email.')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'No users yet' }),
    ).not.toBeInTheDocument();
  });

  it('shows the table and the pagination', () => {
    renderContent({ total: 25 });

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Table pagination' }),
    ).toHaveTextContent('1–10 of 25');
  });

  it('marks the list busy while the next page loads', () => {
    renderContent({ isPlaceholderData: true });

    expect(screen.getByRole('table').closest('[aria-busy]')).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('shows the error and asks again on "Try again"', async () => {
    const userEvents = userEvent.setup();
    const { onRetry } = renderContent({ isError: true, users: [], total: 0 });

    await userEvents.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByText('We couldn’t load the users')).toBeInTheDocument();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('offers "Previous page" on the error of a page after the first', async () => {
    const userEvents = userEvent.setup();
    const { onPrevious } = renderContent({
      isError: true,
      users: [],
      total: 0,
      page: 2,
    });

    await userEvents.click(
      screen.getByRole('button', { name: 'Previous page' }),
    );

    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it('does not offer "Previous page" on the error of the first page', () => {
    renderContent({ isError: true, users: [], total: 0, page: 0 });

    expect(
      screen.queryByRole('button', { name: 'Previous page' }),
    ).not.toBeInTheDocument();
  });
});
