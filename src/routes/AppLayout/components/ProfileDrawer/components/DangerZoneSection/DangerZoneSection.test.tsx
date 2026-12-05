import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DangerZoneSection from './DangerZoneSection';

const renderSection = ({ isAdmin = false, isDisabled = false } = {}) => {
  const onDelete = vi.fn();
  render(
    <DangerZoneSection
      isAdmin={isAdmin}
      isDisabled={isDisabled}
      onDelete={onDelete}
    />,
  );
  return { onDelete };
};

const deleteButton = () =>
  screen.getByRole('button', { name: 'Delete Account' });

const ADMIN_NOTE = 'Admin accounts cannot be self-deleted.';

describe('DangerZoneSection', () => {
  it('shows the warning without needing a confirmation', () => {
    renderSection();
    expect(
      screen.getByText(/permanent and cannot be undone/),
    ).toBeInTheDocument();
  });

  it('is a region named "Danger zone"', () => {
    renderSection();
    expect(
      screen.getByRole('region', { name: 'Danger zone' }),
    ).toBeInTheDocument();
  });

  it('has a heading for people who move by headings', () => {
    renderSection();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Danger zone' }),
    ).toBeInTheDocument();
  });

  it('asks to delete from an enabled button, with no admin note', async () => {
    const { onDelete } = renderSection();

    await userEvent.click(deleteButton());

    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(ADMIN_NOTE)).toBeNull();
    expect(deleteButton()).not.toHaveAttribute('aria-describedby');
  });

  it('is disabled while a form is open', () => {
    renderSection({ isDisabled: true });
    expect(deleteButton()).toBeDisabled();
    expect(screen.queryByText(ADMIN_NOTE)).toBeNull();
  });

  it('is disabled for an admin, and says why', () => {
    renderSection({ isAdmin: true });

    expect(deleteButton()).toBeDisabled();
    expect(deleteButton()).toHaveAccessibleDescription(ADMIN_NOTE);
    expect(screen.getByText(ADMIN_NOTE)).toBeVisible();
  });
});
