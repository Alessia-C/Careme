import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import UsersPagination from './UsersPagination';

const renderPagination = (page: number, totalPages: number) => {
  const onPrevious = vi.fn();
  const onNext = vi.fn();
  render(
    <UsersPagination
      page={page}
      totalPages={totalPages}
      onPrevious={onPrevious}
      onNext={onNext}
    />,
  );
  return { onPrevious, onNext };
};

describe('UsersPagination', () => {
  it('shows the position, counting pages from 1', () => {
    renderPagination(1, 5);

    expect(screen.getByText('Page 2 of 5')).toBeInTheDocument();
  });

  it('shows nothing when there is a single page', () => {
    renderPagination(0, 1);

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('calls onNext and onPrevious from a middle page', async () => {
    const user = userEvent.setup();
    const { onPrevious, onNext } = renderPagination(1, 3);

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Previous' }));

    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it('disables Previous on the first page', async () => {
    const user = userEvent.setup();
    const { onPrevious } = renderPagination(0, 3);
    const previous = screen.getByRole('button', { name: 'Previous' });

    await user.click(previous);

    expect(previous).toHaveAttribute('aria-disabled', 'true');
    expect(onPrevious).not.toHaveBeenCalled();
  });

  it('disables Next on the last page', async () => {
    const user = userEvent.setup();
    const { onNext } = renderPagination(2, 3);
    const next = screen.getByRole('button', { name: 'Next' });

    await user.click(next);

    expect(next).toHaveAttribute('aria-disabled', 'true');
    expect(onNext).not.toHaveBeenCalled();
  });
});
