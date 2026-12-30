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

  it('explains that it is a study project, its limits and the data kept', () => {
    render(<PrivacyPolicyModal />);
    act(() => usePrivacyStore.getState().open());

    expect(screen.getByText(/study project/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Limits of use' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Information we collect' }),
    ).toBeInTheDocument();
  });

  it('names the scrollable text so a screen reader can announce it', () => {
    render(<PrivacyPolicyModal />);
    act(() => usePrivacyStore.getState().open());

    const region = screen.getByRole('region', {
      name: 'Privacy Policy text',
    });
    expect(region).toHaveAttribute('tabindex', '0');
  });

  it('has a section on cookies and browser storage', () => {
    render(<PrivacyPolicyModal />);
    act(() => usePrivacyStore.getState().open());

    expect(
      screen.getByRole('heading', { name: 'Cookies and browser storage' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/only to keep you signed in/i)).toBeInTheDocument();
  });

  it('asks for no consent: it has no cookie banner or choice', () => {
    render(<PrivacyPolicyModal />);
    act(() => usePrivacyStore.getState().open());

    expect(screen.queryByRole('button', { name: /accept|reject/i })).toBeNull();
  });

  it('no longer shows the placeholder text', () => {
    render(<PrivacyPolicyModal />);
    act(() => usePrivacyStore.getState().open());

    expect(screen.queryByText(/being prepared/i)).toBeNull();
  });
});
