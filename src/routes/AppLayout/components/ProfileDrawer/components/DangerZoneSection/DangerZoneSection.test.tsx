import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DangerZoneSection from './DangerZoneSection';

describe('DangerZoneSection', () => {
  it('shows the warning without needing a confirmation', () => {
    render(<DangerZoneSection isDisabled={false} />);
    expect(
      screen.getByText(/permanent and cannot be undone/),
    ).toBeInTheDocument();
  });

  it('is a region named "Danger zone"', () => {
    render(<DangerZoneSection isDisabled={false} />);
    expect(
      screen.getByRole('region', { name: 'Danger zone' }),
    ).toBeInTheDocument();
  });

  it('enables the button unless it is disabled', () => {
    const { rerender } = render(<DangerZoneSection isDisabled={false} />);
    expect(
      screen.getByRole('button', { name: 'Delete Account' }),
    ).toBeEnabled();

    rerender(<DangerZoneSection isDisabled />);
    expect(
      screen.getByRole('button', { name: 'Delete Account' }),
    ).toBeDisabled();
  });
});
