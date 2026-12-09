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

describe('UsersTable', () => {
  it('has the four column headers', () => {
    render(<UsersTable users={[makeUser()]} />);

    const headers = screen
      .getAllByRole('columnheader')
      .map((header) => header.textContent);
    expect(headers).toEqual(['Name', 'Email', 'Role', 'Status']);
  });

  it('shows the full name, email, role and status of a user', () => {
    render(<UsersTable users={[makeUser()]} />);

    const row = screen.getByRole('row', { name: /Chiara Rossi/ });
    expect(within(row).getByText('Chiara Rossi')).toBeInTheDocument();
    expect(within(row).getByText('chiara.rossi@email.com')).toBeInTheDocument();
    expect(within(row).getByText('User')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
  });

  it('shows the label of an admin and of a blocked user', () => {
    render(
      <UsersTable users={[makeUser({ role: 'admin', status: 'blocked' })]} />,
    );

    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
  });

  it('shows a dash for a profile without a name', () => {
    render(
      <UsersTable users={[makeUser({ first_name: '', last_name: '' })]} />,
    );

    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows the name when only one part is set', () => {
    render(<UsersTable users={[makeUser({ first_name: '' })]} />);

    expect(screen.getByText('Rossi')).toBeInTheDocument();
  });

  it('has one row per user, plus the header', () => {
    render(
      <UsersTable
        users={[makeUser(), makeUser({ id: 'u2', email: 'a@email.com' })]}
      />,
    );

    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('is named Users for assistive technology', () => {
    render(<UsersTable users={[makeUser()]} />);

    expect(screen.getByRole('table', { name: 'Users' })).toBeInTheDocument();
  });
});
