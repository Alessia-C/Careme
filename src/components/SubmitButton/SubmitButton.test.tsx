import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SUBMIT_HINT_MESSAGE } from '@/lib/feedbackMessages';
import SubmitButton from './SubmitButton';

describe('SubmitButton', () => {
  it('stays focusable and explains why when the form is not ready', () => {
    render(<SubmitButton label="Save" isDisabled />);

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(SUBMIT_HINT_MESSAGE);
  });

  it('uses the hint it is given instead of the default one', () => {
    render(<SubmitButton label="Save" isDisabled hint="Wait a moment." />);

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAccessibleDescription('Wait a moment.');
    expect(screen.queryByText(SUBMIT_HINT_MESSAGE)).not.toBeInTheDocument();
  });

  it('has no hint and is available when the form is ready', () => {
    render(<SubmitButton label="Save" isDisabled={false} />);

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).not.toHaveAttribute('aria-disabled');
    expect(button).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(SUBMIT_HINT_MESSAGE)).not.toBeInTheDocument();
  });

  it('is aria-disabled while sending, even when the form is ready', () => {
    render(<SubmitButton label="Saving…" isDisabled={false} isSubmitting />);
    expect(screen.getByRole('button', { name: 'Saving…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
