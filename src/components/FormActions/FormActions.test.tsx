import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SAVING_MESSAGE } from '@/lib/feedbackMessages';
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
    expect(
      screen.getByRole('button', { name: 'Save Changes' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the submit button focusable while sending', () => {
    renderActions({ isSubmitting: true });

    const submit = screen.getByRole('button', { name: 'Save Changes' });
    expect(submit).toBeEnabled();
    expect(submit).toHaveAttribute('aria-disabled', 'true');
  });

  it('says that it is saving, politely, while sending', () => {
    renderActions({ isSubmitting: true });
    expect(screen.getByText(SAVING_MESSAGE)).toHaveAttribute(
      'aria-live',
      'polite',
    );
  });

  it('says nothing while not sending', () => {
    renderActions();
    expect(screen.queryByText(SAVING_MESSAGE)).not.toBeInTheDocument();
  });

  it('leaves Cancel usable while sending unless it is told otherwise', () => {
    renderActions({ isSubmitting: true });
    expect(screen.getByRole('button', { name: 'Cancel' })).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('keeps Cancel focusable but ignores it when it is disabled', async () => {
    const onCancel = renderActions({ isCancelDisabled: true });

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).toBeEnabled();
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
