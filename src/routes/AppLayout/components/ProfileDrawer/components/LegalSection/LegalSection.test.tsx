import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LegalSection from './LegalSection';

describe('LegalSection', () => {
  it('is a region named "Legal" with the privacy policy button', () => {
    render(<LegalSection />);

    expect(
      within(screen.getByRole('region', { name: 'Legal' })).getByRole(
        'button',
        { name: 'Privacy Policy' },
      ),
    ).toBeInTheDocument();
  });
});
