import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import usePrivacyStore from '@/stores/privacyStore';
import PrivacyPolicyModal from './PrivacyPolicyModal';

describe('PrivacyPolicyModal', () => {
  beforeEach(() => usePrivacyStore.setState({ isOpen: false }));

  it('is not on screen while the store is closed', () => {
    render(<PrivacyPolicyModal />);

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the policy in a dialog named "Privacy Policy" when opened', () => {
    render(<PrivacyPolicyModal />);

    act(() => usePrivacyStore.getState().open());

    expect(
      screen.getByRole('dialog', { name: 'Privacy Policy' }),
    ).toBeInTheDocument();
  });

  it('closes from the Close button', async () => {
    render(<PrivacyPolicyModal />);
    act(() => usePrivacyStore.getState().open());

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(usePrivacyStore.getState().isOpen).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
