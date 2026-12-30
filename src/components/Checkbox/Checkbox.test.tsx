import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Checkbox from './Checkbox';

describe('Checkbox', () => {
  it('is named by its label and reports the change', async () => {
    const onChange = vi.fn();
    render(
      <Checkbox name="terms" checked={false} onChange={onChange}>
        Accept the terms
      </Checkbox>,
    );

    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Accept the terms' }),
    );

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('describes the checkbox with the error and marks it invalid', () => {
    render(
      <Checkbox
        name="terms"
        checked={false}
        onChange={() => {}}
        error="Accept the terms"
      >
        Terms
      </Checkbox>,
    );

    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(checkbox).toHaveAccessibleDescription('Accept the terms');
  });

  it('announces the error when it appears', () => {
    render(
      <Checkbox
        name="terms"
        checked={false}
        onChange={() => {}}
        error="Accept the terms"
      >
        Terms
      </Checkbox>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Accept the terms');
  });

  it('has no error attributes without an error', () => {
    render(
      <Checkbox name="terms" checked onChange={() => {}}>
        Terms
      </Checkbox>,
    );

    expect(screen.getByRole('checkbox')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('toggles when the text of the label is clicked', async () => {
    const onChange = vi.fn();
    render(
      <Checkbox name="terms" checked={false} onChange={onChange}>
        Accept the terms
      </Checkbox>,
    );

    await userEvent.click(screen.getByText('Accept the terms'));

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('does not toggle when a button inside the label is clicked', async () => {
    const onChange = vi.fn();
    const onOpen = vi.fn();
    render(
      <Checkbox name="terms" checked={false} onChange={onChange}>
        Read the{' '}
        <button type="button" onClick={onOpen}>
          policy
        </button>
      </Checkbox>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'policy' }));

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });
});
