import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import FormActions from './FormActions';

const renderActions = (
  props: Partial<Parameters<typeof FormActions>[0]> = {},
) => {
  const onCancel = vi.fn();
  render(
    <FormActions
      submitLabel="Save Changes"
      isSubmitDisabled={false}
      isSubmitting={false}
      onCancel={onCancel}
      {...props}
    />,
  );
  return onCancel;
};

describe('FormActions', () => {
  it('has a submit button and a Cancel button', () => {
    renderActions();
    expect(
      screen.getByRole('button', { name: 'Save Changes' }),
    ).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('disables the submit button for what the user must fix', () => {
    renderActions({ isSubmitDisabled: true });
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
  });

  it('keeps both buttons focusable while sending, and ignores Cancel', async () => {
    const onCancel = renderActions({ isSubmitting: true });

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeEnabled();
    expect(cancel).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(cancel);

    expect(onCancel).not.toHaveBeenCalled();
  });

  it('calls onCancel', async () => {
    const onCancel = renderActions();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
