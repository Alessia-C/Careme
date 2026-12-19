import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import UserBadge from './UserBadge';

const renderBadge = (
  names = { firstName: 'Jane', lastName: 'Doe', email: 'jane@example.com' },
  onClick = vi.fn(),
) => {
  render(<UserBadge {...names} onClick={onClick} />);
  return onClick;
};

describe('UserBadge', () => {
  it('shows the initials of the user', () => {
    renderBadge();
    expect(screen.getByText('JD')).toBeInTheDocument();
  });

  it('is a button named after the initials, the action and the full name', () => {
    renderBadge();
    expect(
      screen.getByRole('button', { name: 'JD, Your profile (Jane Doe)' }),
    ).toBeInTheDocument();
  });

  it('announces that it opens a dialog', () => {
    renderBadge();
    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    );
  });

  it('hides the initials from assistive technology', () => {
    renderBadge();
    expect(screen.getByText('JD')).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses the email as name when both names are empty', () => {
    renderBadge({ firstName: '', lastName: '', email: 'jane@example.com' });
    expect(
      screen.getByRole('button', {
        name: 'J, Your profile (jane@example.com)',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('J')).toBeInTheDocument();
  });

  it('calls onClick when it is clicked', async () => {
    const onClick = renderBadge();
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('can be used with the keyboard', async () => {
    const onClick = renderBadge();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
