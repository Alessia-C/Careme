import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import SearchInput from './SearchInput';

describe('SearchInput', () => {
  it('is a search box named "Search" (there is no visible label)', () => {
    render(<SearchInput />);
    expect(
      screen.getByRole('searchbox', { name: 'Search' }),
    ).toBeInTheDocument();
  });

  it('can be named by the page instead of "Search"', () => {
    render(<SearchInput aria-label="Search products" />);
    expect(
      screen.getByRole('searchbox', { name: 'Search products' }),
    ).toBeInTheDocument();
  });

  it('shows the placeholder', () => {
    render(<SearchInput />);
    expect(screen.getByRole('searchbox')).toHaveAttribute(
      'placeholder',
      'Search...',
    );
  });

  it('describes itself with the default helper text', () => {
    render(<SearchInput />);
    expect(screen.getByRole('searchbox')).toHaveAccessibleDescription(
      'Type and press Enter to search',
    );
  });

  it('accepts a custom helper text', () => {
    render(<SearchInput helperText="Search by product name" />);
    expect(screen.getByRole('searchbox')).toHaveAccessibleDescription(
      'Search by product name',
    );
  });

  it('forwards typing to onChange', async () => {
    const onChange = vi.fn();
    render(<SearchInput onChange={onChange} />);
    await userEvent.type(screen.getByRole('searchbox'), 'serum');
    expect(onChange).toHaveBeenCalledTimes(5);
  });

  it('shows an error state, described by the helper', () => {
    render(<SearchInput status="error" helperText="Invalid characters" />);
    const input = screen.getByRole('searchbox');
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Invalid characters');
  });

  it('can be disabled', () => {
    render(<SearchInput disabled />);
    expect(screen.getByRole('searchbox')).toBeDisabled();
  });

  it('announces the error message', () => {
    render(<SearchInput status="error" helperText="Invalid characters" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid characters');
  });

  it('does not announce the helper when there is no error', () => {
    render(<SearchInput />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('has no description when the helper is empty', () => {
    render(<SearchInput helperText="" />);
    expect(screen.getByRole('searchbox')).not.toHaveAttribute(
      'aria-describedby',
    );
  });
});
