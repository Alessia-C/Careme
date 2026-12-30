import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LegalFooter from './LegalFooter';

describe('LegalFooter', () => {
  it('has a button that opens the privacy policy', () => {
    render(<LegalFooter />);

    expect(
      within(screen.getByRole('contentinfo')).getByRole('button', {
        name: 'Privacy Policy',
      }),
    ).toBeInTheDocument();
  });
});
