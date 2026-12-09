import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import TablePagination from './TablePagination';

const renderFooter = (
  overrides: Partial<Parameters<typeof TablePagination>[0]> = {},
) => {
  const handlers = {
    onPageSizeChange: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
  };
  render(
    <TablePagination
      page={0}
      pageSize={5}
      total={8}
      pageSizeOptions={[5, 10, 20]}
      {...handlers}
      {...overrides}
    />,
  );
  return handlers;
};

const footer = () =>
  screen.getByRole('navigation', { name: 'Table pagination' });

describe('TablePagination', () => {
  it('shows the range of the first page', () => {
    renderFooter();

    expect(footer()).toHaveTextContent('1–5 of 8');
  });

  it('cuts the range at the total on the last page', () => {
    renderFooter({ page: 1 });

    expect(footer()).toHaveTextContent('6–8 of 8');
  });

  it('shows 0–0 when there are no rows', () => {
    renderFooter({ total: 0 });

    expect(footer()).toHaveTextContent('0–0 of 0');
  });

  it('announces the range', () => {
    renderFooter();

    expect(screen.getByText('1–5').parentElement).toHaveAttribute(
      'role',
      'status',
    );
  });

  it('shows the rows per page and the options', () => {
    renderFooter();

    const select = screen.getByLabelText('Rows per page');
    expect(select).toHaveValue('5');
    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['5', '10', '20']);
  });

  it('tells the new rows per page as a number', async () => {
    const { onPageSizeChange } = renderFooter();

    await userEvent.selectOptions(screen.getByLabelText('Rows per page'), '10');

    expect(onPageSizeChange).toHaveBeenCalledWith(10);
  });

  it('calls onNext and onPrevious with the arrows', async () => {
    const { onNext, onPrevious } = renderFooter({ page: 1, total: 20 });

    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await userEvent.click(
      screen.getByRole('button', { name: 'Previous page' }),
    );

    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it('disables Previous on the first page and Next on the last', () => {
    renderFooter({ page: 0, total: 5 });

    expect(
      screen.getByRole('button', { name: 'Previous page' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('enables the arrows in the middle', () => {
    renderFooter({ page: 1, total: 20 });

    expect(
      screen.getByRole('button', { name: 'Previous page' }),
    ).toHaveAttribute('aria-disabled', 'false');
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
  });
});
