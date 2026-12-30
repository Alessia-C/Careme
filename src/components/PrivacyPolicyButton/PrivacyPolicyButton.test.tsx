import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import usePrivacyStore from '@/stores/privacyStore';
import PrivacyPolicyButton from './PrivacyPolicyButton';

describe('PrivacyPolicyButton', () => {
  beforeEach(() => usePrivacyStore.setState({ isOpen: false }));

  it('is a button that tells it opens a dialog', () => {
    render(<PrivacyPolicyButton />);

    expect(
      screen.getByRole('button', { name: 'Privacy Policy' }),
    ).toHaveAttribute('aria-haspopup', 'dialog');
  });

  it('opens the policy on click and never submits a form', async () => {
    render(<PrivacyPolicyButton />);
    const button = screen.getByRole('button', { name: 'Privacy Policy' });

    await userEvent.click(button);

    expect(usePrivacyStore.getState().isOpen).toBe(true);
    expect(button).toHaveAttribute('type', 'button');
  });
});
