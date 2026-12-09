import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { UserListItem } from '@/lib/users/usersApi';
import UsersTable from './UsersTable';

const makeUser = (overrides: Partial<UserListItem> = {}): UserListItem => ({
  id: 'u1',
  first_name: 'Chiara',
  last_name: 'Rossi',
  email: 'chiara.rossi@email.com',
  role: 'user',
  status: 'active',
  ...overrides,
});

const pagination = {
  page: 0,
  pageSize: 10,
  total: 1,
  pageSizeOptions: [5, 10, 20],
  onPageSizeChange: () => undefined,
  onPrevious: () => undefined,
  onNext: () => undefined,
};

describe('UsersTable', () => {
  it('has the four column headers', () => {
    render(<UsersTable users={[makeUser()]} pagination={pagination} />);

    const headers = screen
      .getAllByRole('columnheader')
      .map((header) => header.textContent);
    expect(headers).toEqual(['Name', 'Email', 'Role', 'Status']);
  });

  it('shows the full name, email, role and status of a user', () => {
    render(<UsersTable users={[makeUser()]} pagination={pagination} />);

    const row = screen.getByRole('row', { name: /Chiara Rossi/ });
    expect(within(row).getByText('Chiara Rossi')).toBeInTheDocument();
    expect(within(row).getByText('chiara.rossi@email.com')).toBeInTheDocument();
    expect(within(row).getByText('User')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
  });

  it('shows the label of an admin and of a blocked user', () => {
    render(
      <UsersTable
        users={[makeUser({ role: 'admin', status: 'blocked' })]}
        pagination={pagination}
      />,
    );

    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
  });

  it('shows a dash for a profile without a name', () => {
    render(
      <UsersTable
        users={[makeUser({ first_name: '', last_name: '' })]}
        pagination={pagination}
      />,
    );

    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows the name when only one part is set', () => {
    render(
      <UsersTable
        users={[makeUser({ first_name: '' })]}
        pagination={pagination}
      />,
    );

    expect(screen.getByText('Rossi')).toBeInTheDocument();
  });

  it('has one row per user, plus the header', () => {
    render(
      <UsersTable
        users={[makeUser(), makeUser({ id: 'u2', email: 'a@email.com' })]}
        pagination={pagination}
      />,
    );

    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('is named Users for assistive technology', () => {
    render(<UsersTable users={[makeUser()]} pagination={pagination} />);

    expect(screen.getByRole('table', { name: 'Users' })).toBeInTheDocument();
  });

  it('shows the initials of the user in the avatar', () => {
    render(<UsersTable users={[makeUser()]} pagination={pagination} />);

    expect(screen.getByText('CR')).toBeInTheDocument();
  });

  it('has the pagination in the footer', () => {
    render(<UsersTable users={[makeUser()]} pagination={pagination} />);

    expect(
      screen.getByRole('navigation', { name: 'Table pagination' }),
    ).toBeInTheDocument();
  });
});
