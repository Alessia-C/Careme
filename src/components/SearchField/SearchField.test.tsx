import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SearchField, { SEARCH_DEBOUNCE_MS } from './SearchField';

const LABEL = 'Search things by name';
const PLACEHOLDER = 'Search by name';

const getSearchbox = () => screen.getByRole('searchbox', { name: LABEL });

afterEach(() => {
  vi.useRealTimers();
});

// Typing with a fake clock, so the pause after the last key is under control.
const setupWithFakeTimers = () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
};

describe('SearchField', () => {
  it('is a search landmark with the label and placeholder it is given', () => {
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={vi.fn()}
      />,
    );
    expect(screen.getByRole('search')).toBeInTheDocument();
    expect(getSearchbox()).toHaveAttribute('placeholder', PLACEHOLDER);
  });

  it('is enabled', () => {
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={vi.fn()}
      />,
    );
    expect(getSearchbox()).toBeEnabled();
  });

  it('does not search on every key', async () => {
    const user = setupWithFakeTimers();
    const onSearch = vi.fn();
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={onSearch}
      />,
    );

    await user.type(getSearchbox(), 'serum');

    expect(onSearch).not.toHaveBeenCalled();
  });

  it('searches the trimmed term after a pause in typing', async () => {
    const user = setupWithFakeTimers();
    const onSearch = vi.fn();
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={onSearch}
      />,
    );

    await user.type(getSearchbox(), '  serum ');
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));

    expect(onSearch).toHaveBeenCalledExactlyOnceWith('serum');
  });

  it('restarts the pause on every key', async () => {
    const user = setupWithFakeTimers();
    const onSearch = vi.fn();
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={onSearch}
      />,
    );

    await user.type(getSearchbox(), 'se');
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 100));
    await user.type(getSearchbox(), 'rum');
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));

    expect(onSearch).toHaveBeenCalledExactlyOnceWith('serum');
  });

  it('searches at once on Enter and not again after the pause', async () => {
    const user = setupWithFakeTimers();
    const onSearch = vi.fn();
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={onSearch}
      />,
    );

    await user.type(getSearchbox(), 'serum{Enter}');
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));

    expect(onSearch).toHaveBeenCalledExactlyOnceWith('serum');
  });

  it('does not search after it is removed from the page', async () => {
    const user = setupWithFakeTimers();
    const onSearch = vi.fn();
    const { unmount } = render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={onSearch}
      />,
    );
    await user.type(getSearchbox(), 'serum');

    unmount();
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));

    expect(onSearch).not.toHaveBeenCalled();
  });

  it('shows the error after the pause for a forbidden character', async () => {
    const user = setupWithFakeTimers();
    const onSearch = vi.fn();
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={onSearch}
      />,
    );

    await user.type(getSearchbox(), 'a%');
    // Not while the user is still typing.
    expect(getSearchbox()).toBeValid();
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));

    expect(getSearchbox()).toBeInvalid();
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('searches the trimmed term on Enter', async () => {
    const onSearch = vi.fn();
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={onSearch}
      />,
    );

    await userEvent.type(getSearchbox(), '  serum {Enter}');

    expect(onSearch).toHaveBeenCalledExactlyOnceWith('serum');
  });

  it('restores the full list when the field is cleared', async () => {
    const user = setupWithFakeTimers();
    const onSearch = vi.fn();
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={onSearch}
      />,
    );
    await user.type(getSearchbox(), 'serum{Enter}');
    onSearch.mockClear();

    await user.clear(getSearchbox());
    // At once, and not a second time after the pause.
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));

    expect(onSearch).toHaveBeenCalledExactlyOnceWith('');
  });

  it('shows an inline error and does not search forbidden characters', async () => {
    const onSearch = vi.fn();
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={onSearch}
      />,
    );

    await userEvent.type(getSearchbox(), 'Serum (30ml){Enter}');

    expect(onSearch).not.toHaveBeenCalled();
    expect(getSearchbox()).toBeInvalid();
    expect(getSearchbox()).toHaveAccessibleDescription(
      'Search contains invalid characters',
    );
  });

  it('dismisses the error when the user types again', async () => {
    const user = userEvent.setup();
    render(
      <SearchField
        label={LABEL}
        placeholder={PLACEHOLDER}
        onSearch={vi.fn()}
      />,
    );
    await user.type(getSearchbox(), 'a%{Enter}');

    await user.type(getSearchbox(), 'b');

    expect(getSearchbox()).toBeValid();
  });
});
